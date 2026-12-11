"use server";

import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { MAX_REPORT_CANDIDATES, buildReportPackage } from "@/lib/ats/report";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ReportPackageResult {
  ok: boolean;
  text?: string;
  message?: string;
}

/**
 * Junta vaga + finalistas (na ordem de classificação) num texto pronto para
 * colar no Claude. Não chama nenhuma IA: custo zero.
 */
export async function getReportPackage(jobId: string, applicationIds: string[]): Promise<ReportPackageResult> {
  await requireAdmin();
  const ids = Array.from(new Set(applicationIds.filter((id) => UUID_RE.test(id))));
  if (ids.length === 0) return { ok: false, message: "Escolha pelo menos um candidato." };
  if (ids.length > MAX_REPORT_CANDIDATES) return { ok: false, message: `Escolha no máximo ${MAX_REPORT_CANDIDATES} candidatos.` };

  try {
    const text = await buildReportPackage(getSupabaseAdminClient(), jobId, ids);
    if (!text) return { ok: false, message: "Candidatos não encontrados nesta vaga." };
    return { ok: true, text };
  } catch (err) {
    console.error("[ats] falha ao montar pacote do relatório", err);
    return { ok: false, message: "Não foi possível montar o pacote agora. Tente de novo." };
  }
}
