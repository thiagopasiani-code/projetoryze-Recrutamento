"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { logAiUsage } from "@/lib/ai/usage";
import {
  MAX_REPORT_CANDIDATES,
  generateReportContent,
  normalizeReportContent,
  type ReportContent,
} from "@/lib/ats/report";

export interface ReportActionState {
  status: "idle" | "error";
  message?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanIds(ids: string[]): string[] {
  return Array.from(new Set(ids.filter((id) => UUID_RE.test(id))));
}

/**
 * Cria o relatório: a IA escreve o rascunho a partir de currículo,
 * entrevistas e anotações. Os candidatos vêm na ordem de classificação.
 */
export async function createJobReport(jobId: string, applicationIds: string[]): Promise<ReportActionState> {
  const session = await requireAdmin();
  const ids = cleanIds(applicationIds);
  if (ids.length === 0) return { status: "error", message: "Escolha pelo menos um candidato." };
  if (ids.length > MAX_REPORT_CANDIDATES) {
    return { status: "error", message: `Escolha no máximo ${MAX_REPORT_CANDIDATES} candidatos.` };
  }

  const supabase = getSupabaseAdminClient();
  let generated;
  try {
    generated = await generateReportContent(supabase, jobId, ids);
  } catch (err) {
    console.error("[ats] falha ao gerar relatório", err);
    const msg = err instanceof Error && err.message.startsWith("IA não está configurada") ? err.message : null;
    return {
      status: "error",
      message: msg ?? "A IA não conseguiu gerar o relatório agora. Tente de novo em alguns minutos.",
    };
  }

  await logAiUsage(session.userId, "ats_report", generated.ai.model, generated.ai.usage);

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("ats_job_reports")
    .insert({
      job_posting_id: jobId,
      application_ids: ids,
      content: generated.content,
      ai_provider: generated.ai.provider,
      ai_model: generated.ai.model,
      generated_at: now,
      created_by: session.userId,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[ats] falha ao salvar relatório", error);
    return { status: "error", message: "O texto foi gerado, mas não foi possível salvar. Tente de novo." };
  }

  revalidatePath(`/vagas-admin/${jobId}/relatorio`);
  redirect(`/vagas-admin/${jobId}/relatorio/${data.id}`);
}

/** Salva as edições do recrutador (texto e ordem dos candidatos). */
export async function saveJobReport(
  jobId: string,
  reportId: string,
  content: ReportContent
): Promise<ReportActionState> {
  await requireAdmin();
  const normalized = normalizeReportContent(content);
  const ids = cleanIds(normalized.candidatos.map((c) => c.applicationId));

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase
    .from("ats_job_reports")
    .update({ content: normalized, application_ids: ids, updated_at: new Date().toISOString() })
    .eq("id", reportId)
    .eq("job_posting_id", jobId);

  if (error) {
    console.error("[ats] falha ao salvar edição do relatório", error);
    return { status: "error", message: "Não foi possível salvar. Tente de novo." };
  }
  revalidatePath(`/vagas-admin/${jobId}/relatorio/${reportId}`);
  return { status: "idle", message: "Salvo." };
}
