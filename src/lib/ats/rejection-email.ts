import type { SupabaseClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { cancelRejectionEmail, sendRejectionEmail, type RejectionEmailVariant } from "@/lib/email/rejection";

/** Quanto tempo o aviso espera antes de sair (decisão do cliente em 2026-12-10). */
export const REJECTION_EMAIL_DELAY_HOURS = 24;

/** Texto do e-mail conforme o motivo (0031). Quem desistiu nem chega aqui. */
export function rejectionEmailVariant(reason: string): RejectionEmailVariant {
  if (["reprovado_entrevista_tecnico", "reprovado_entrevista_comportamental", "reprovado_cliente"].includes(reason)) {
    return "pos_entrevista";
  }
  if (["pretensao_acima", "beneficios_atuais_melhores", "regime_contratacao", "localizacao_modelo"].includes(reason)) {
    return "condicoes";
  }
  if (reason === "vaga_fechada") return "vaga_fechada";
  return "triagem";
}

/**
 * Programa o e-mail de rejeição para daqui a 24 horas, uma única vez por
 * candidatura. `rejection_email_sent_at` é a marca de "já programado" (mesmo
 * padrão de `whatsapp_invite_sent_at`), e o `.is(..., null)` no update é a
 * guarda contra corrida.
 */
export async function maybeSendRejectionEmail(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  applicationId: string,
  jobId: string,
  reason: string
): Promise<void> {
  const { data: application } = await supabase
    .from("ats_applications")
    .select("name, email, rejection_email_sent_at")
    .eq("id", applicationId)
    .maybeSingle();

  if (!application || application.rejection_email_sent_at) return;

  const scheduledFor = new Date(Date.now() + REJECTION_EMAIL_DELAY_HOURS * 60 * 60 * 1000);

  const { error, count } = await supabase
    .from("ats_applications")
    .update(
      {
        rejection_email_sent_at: new Date().toISOString(),
        rejection_email_scheduled_for: scheduledFor.toISOString(),
        rejection_email_cancelled_at: null,
      },
      { count: "exact" }
    )
    .eq("id", applicationId)
    .is("rejection_email_sent_at", null);

  if (error) {
    console.error("[ats] falha ao marcar e-mail de rejeição", error);
    return;
  }
  if (!count) return;

  const { data: job } = await supabase.from("ats_job_postings").select("title").eq("id", jobId).maybeSingle();

  const host = (await headers()).get("host");
  const protocol = process.env.NODE_ENV === "development" ? "http" : "https";
  const vagasLink = `${protocol}://${host}/vagas`;

  try {
    const emailId = await sendRejectionEmail(
      application.email,
      application.name,
      job?.title ?? "a vaga",
      vagasLink,
      rejectionEmailVariant(reason),
      scheduledFor
    );
    if (emailId) {
      await supabase.from("ats_applications").update({ rejection_email_id: emailId }).eq("id", applicationId);
    }
  } catch (err) {
    // Não bloqueia a mudança de etapa. Libera a marca para uma nova tentativa
    // numa próxima rejeição.
    console.error("[ats] falha ao programar e-mail de rejeição", err);
    await supabase
      .from("ats_applications")
      .update({ rejection_email_sent_at: null, rejection_email_scheduled_for: null })
      .eq("id", applicationId);
  }
}

/**
 * Cancela o e-mail de rejeição se ele ainda não saiu (dentro das 24 horas).
 * Chamado quando a candidatura sai de "Rejeitado" ou pelo botão "Cancelar
 * envio". Devolve `true` se havia um envio programado e ele foi cancelado.
 */
export async function maybeCancelRejectionEmail(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  applicationId: string
): Promise<boolean> {
  const { data: app } = await supabase
    .from("ats_applications")
    .select("rejection_email_id, rejection_email_scheduled_for, rejection_email_cancelled_at")
    .eq("id", applicationId)
    .maybeSingle();

  if (!app?.rejection_email_scheduled_for || app.rejection_email_cancelled_at) return false;
  if (new Date(app.rejection_email_scheduled_for) <= new Date()) return false;

  try {
    if (app.rejection_email_id) await cancelRejectionEmail(app.rejection_email_id);
  } catch (err) {
    console.error("[ats] falha ao cancelar e-mail de rejeição", err);
    return false;
  }

  await supabase
    .from("ats_applications")
    .update({
      rejection_email_cancelled_at: new Date().toISOString(),
      rejection_email_sent_at: null,
      rejection_email_id: null,
    })
    .eq("id", applicationId);
  return true;
}
