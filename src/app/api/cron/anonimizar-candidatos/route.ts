import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Prazo decidido com o Thiago em 10/12: 24 meses após o último contato. */
const RETENTION_MONTHS = 24;
const BATCH = 200;

/**
 * Rotina semanal da Vercel (vercel.json). Anonimiza candidaturas
 * REJEITADAS cujo último contato passou de 24 meses, desde que a mesma
 * pessoa (mesmo e-mail) não tenha nenhuma outra candidatura mais recente.
 * Contratados não entram: há relação de trabalho e outra base legal.
 *
 * Apaga: nome, e-mail, telefone, LinkedIn, cidade, anotações, análise da
 * IA, respostas às perguntas, currículo (arquivo) e o conteúdo das
 * entrevistas do Fathom. Mantém os números do painel.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Não autorizado.", { status: 401 });
  }

  const supabase = getSupabaseAdminClient();
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - RETENTION_MONTHS);
  const cutoffIso = cutoff.toISOString();

  const { data: candidates, error } = await supabase
    .from("ats_applications")
    .select("id, email, resume_storage_path")
    .eq("pipeline_status", "rejeitado")
    .is("anonymized_at", null)
    .lt("updated_at", cutoffIso)
    .limit(BATCH);
  if (error) {
    console.error("[lgpd] falha ao buscar candidaturas", error);
    return Response.json({ ok: false }, { status: 500 });
  }

  let anonymized = 0;
  let skipped = 0;
  for (const app of candidates ?? []) {
    // A mesma pessoa teve contato recente em outra vaga (ou está ativa,
    // ou foi contratada): o prazo conta a partir do último contato.
    const { count } = await supabase
      .from("ats_applications")
      .select("id", { count: "exact", head: true })
      .ilike("email", app.email)
      .neq("id", app.id)
      .is("anonymized_at", null)
      .or(`updated_at.gte.${cutoffIso},pipeline_status.neq.rejeitado`);
    if (count) {
      skipped++;
      continue;
    }

    const now = new Date().toISOString();
    if (app.resume_storage_path) {
      const { error: rmError } = await supabase.storage.from("ats-resumes").remove([app.resume_storage_path]);
      if (rmError) console.error("[lgpd] falha ao apagar currículo", app.id, rmError);
    }

    const results = await Promise.all([
      supabase
        .from("ats_applications")
        .update({
          name: "Candidato anonimizado",
          email: `anonimizado+${app.id}@ryzerh.invalid`,
          phone: null,
          linkedin_url: null,
          city: null,
          resume_storage_path: "",
          score_reasoning: null,
          recruiter_notes: null,
          current_benefits: [],
          candidate_user_id: null,
          anonymized_at: now,
        })
        .eq("id", app.id),
      supabase.from("ats_application_answers").delete().eq("application_id", app.id),
      supabase
        .from("ats_interviews")
        .update({ title: null, summary_markdown: null, transcript_text: null, invitee_emails: [], share_url: null })
        .eq("application_id", app.id),
      supabase
        .from("talent_pool")
        .update({
          name: "Candidato anonimizado",
          email: `anonimizado+${app.id}@ryzerh.invalid`,
          phone: null,
          linkedin_url: null,
          summary: null,
          skills: [],
          target_role: null,
          resume_storage_path: null,
          candidate_user_id: null,
          anonymized_at: now,
        })
        .eq("ats_application_id", app.id),
    ]);
    const failed = results.find((r) => r.error);
    if (failed) {
      console.error("[lgpd] falha ao anonimizar", app.id, failed.error);
      continue;
    }
    anonymized++;
  }

  return Response.json({ ok: true, anonymized, skipped });
}
