import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeReportContent } from "@/lib/ats/report";
import { ReportEditor } from "./report-editor";

export const metadata = { title: "Revisar relatório — Ryze" };

export default async function RelatorioEditarPage({ params }: { params: Promise<{ id: string; reportId: string }> }) {
  const { id, reportId } = await params;
  const supabase = getSupabaseAdminClient();

  const { data: report } = await supabase
    .from("ats_job_reports")
    .select("id, content, ai_model, generated_at")
    .eq("id", reportId)
    .eq("job_posting_id", id)
    .maybeSingle();
  if (!report) notFound();

  const content = normalizeReportContent(report.content);

  return (
    <div>
      <Link
        href={`/vagas-admin/${id}/relatorio`}
        className="inline-flex items-center gap-1.5 text-body-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Relatórios da vaga
      </Link>
      <h1 className="mt-3 font-display text-display-md font-semibold text-fg">Revisar relatório</h1>
      <p className="mt-1 max-w-2xl text-body-sm text-fg-muted">
        Rascunho escrito pela IA{report.ai_model ? ` (${report.ai_model})` : ""}. Confira cada texto antes de enviar ao
        cliente: a IA pode errar. Pretensão e disponibilidade vieram do cadastro do candidato.
      </p>
      <ReportEditor jobId={id} reportId={report.id} initial={content} />
    </div>
  );
}
