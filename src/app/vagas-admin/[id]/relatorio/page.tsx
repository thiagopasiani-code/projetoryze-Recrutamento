import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { FUNNEL_ORDER, STAGES, normalizeStatus } from "@/lib/ats/pipeline";
import { MAX_REPORT_CANDIDATES } from "@/lib/ats/report";
import { NewReportForm, type ReportCandidateOption } from "./new-report-form";

export const metadata = { title: "Relatório de finalistas — Ryze" };

// A geração pela IA lê currículos e transcrições: pode levar 1 a 3 minutos.
export const maxDuration = 300;

export default async function RelatorioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getSupabaseAdminClient();

  const { data: job } = await supabase.from("ats_job_postings").select("id, title").eq("id", id).maybeSingle();
  if (!job) notFound();

  const [{ data: apps }, { data: interviews }, { data: reports }] = await Promise.all([
    supabase
      .from("ats_applications")
      .select("id, name, pipeline_status, score")
      .eq("job_posting_id", id)
      .neq("pipeline_status", "rejeitado"),
    supabase.from("ats_interviews").select("application_id").eq("status", "vinculada").not("application_id", "is", null),
    supabase
      .from("ats_job_reports")
      .select("id, created_at, updated_at, application_ids, ai_model")
      .eq("job_posting_id", id)
      .order("created_at", { ascending: false }),
  ]);

  const withInterview = new Set((interviews ?? []).map((i) => i.application_id as string));
  const stageLabel = new Map(STAGES.map((s) => [s.key, s.label]));

  const options: ReportCandidateOption[] = (apps ?? [])
    .map((a) => {
      const status = normalizeStatus(a.pipeline_status);
      return {
        id: a.id as string,
        name: a.name as string,
        stage: stageLabel.get(status) ?? status,
        order: FUNNEL_ORDER[status] ?? 0,
        score: (a.score as number | null) ?? 0,
        hasInterview: withInterview.has(a.id as string),
        preselected: status === "finalista_enviado",
      };
    })
    .sort((a, b) => b.order - a.order || b.score - a.score);

  // Sem ninguém em "Finalista enviado", sugere quem passou pela entrevista.
  if (!options.some((o) => o.preselected)) {
    options.forEach((o) => {
      if (o.order === FUNNEL_ORDER.entrevista_ryze) o.preselected = true;
    });
  }

  const names = new Map(options.map((o) => [o.id, o.name]));

  return (
    <div>
      <Link href={`/vagas-admin/${id}`} className="inline-flex items-center gap-1.5 text-body-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" /> {job.title}
      </Link>
      <h1 className="mt-3 font-display text-display-md font-semibold text-fg">Relatório de finalistas</h1>
      <p className="mt-1 max-w-2xl text-body-sm text-fg-muted">
        A IA escreve um rascunho a partir do currículo, das entrevistas do Fathom e das suas anotações. Pretensão,
        disponibilidade e dados da vaga vêm do sistema. Você revisa, ajusta e baixa o PDF no padrão Ryze, já com os
        currículos anexados.
      </p>

      {reports && reports.length > 0 && (
        <div className="mt-6">
          <h2 className="font-display text-heading-sm font-semibold text-fg">Relatórios desta vaga</h2>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-bg">
            {reports.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/vagas-admin/${id}/relatorio/${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-bg-surface"
                >
                  <span className="flex items-center gap-2 text-body-sm text-fg">
                    <FileText className="h-4 w-4 text-fg-muted" />
                    {(r.application_ids as string[]).map((a) => names.get(a) ?? "Candidato").join(", ")}
                  </span>
                  <span className="text-caption text-fg-muted">
                    {new Date(r.updated_at).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "America/Sao_Paulo",
                    })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8">
        <h2 className="font-display text-heading-sm font-semibold text-fg">Novo relatório</h2>
        <NewReportForm jobId={id} options={options} max={MAX_REPORT_CANDIDATES} />
      </div>
    </div>
  );
}
