import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeReportContent } from "@/lib/ats/report";
import { renderReportPdf } from "@/lib/ats/report-pdf";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function fileName(title: string): string {
  const clean = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/(^_|_$)/g, "");
  return `Relatorio_Candidatos_${clean || "Vaga"}.pdf`;
}

/**
 * PDF final: relatório → capa "Currículos" → currículos originais, sem
 * nenhuma alteração, na ordem de classificação (padrão Ryze).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; reportId: string }> }) {
  await requireAdmin();
  const { id, reportId } = await ctx.params;
  const supabase = getSupabaseAdminClient();

  const { data: report } = await supabase
    .from("ats_job_reports")
    .select("content")
    .eq("id", reportId)
    .eq("job_posting_id", id)
    .maybeSingle();
  if (!report) return new Response("Relatório não encontrado.", { status: 404 });

  const content = normalizeReportContent(report.content);

  let logo: Buffer | null = null;
  try {
    logo = await readFile(path.join(process.cwd(), "public/brand/ryze-logo.png"));
  } catch {
    logo = null;
  }

  const reportPdf = await renderReportPdf(content, logo);
  const merged = await PDFDocument.load(reportPdf);

  const ids = content.candidatos.map((c) => c.applicationId).filter(Boolean);
  const { data: apps } = ids.length
    ? await supabase.from("ats_applications").select("id, resume_storage_path").eq("job_posting_id", id).in("id", ids)
    : { data: [] };
  const pathById = new Map((apps ?? []).map((a) => [a.id as string, a.resume_storage_path as string | null]));

  for (const appId of ids) {
    const storagePath = pathById.get(appId);
    if (!storagePath) continue;
    try {
      const { data } = await supabase.storage.from("ats-resumes").download(storagePath);
      if (!data) continue;
      const cv = await PDFDocument.load(await data.arrayBuffer(), { ignoreEncryption: true });
      const pages = await merged.copyPages(cv, cv.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
    } catch (err) {
      // Um currículo ilegível não impede o relatório; fica de fora do anexo.
      console.error("[ats] currículo não anexado ao relatório", appId, err);
    }
  }

  const bytes = await merged.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fileName(content.vaga.titulo)}"`,
      "Cache-Control": "no-store",
    },
  });
}
