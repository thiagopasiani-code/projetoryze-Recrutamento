import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { FUNNEL_ORDER, STAGES, normalizeStatus } from "@/lib/ats/pipeline";
import { MAX_REPORT_CANDIDATES } from "@/lib/ats/report";
import { NewReportForm, type ReportCandidateOption } from "./new-report-form";

export const metadata = { title: "Relatório de finalistas — Ryze" };

// Ler o texto de vários currículos em PDF pode levar alguns segundos.
export const maxDuration = 60;

export default async function RelatorioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getSupabaseAdminClient();

  const { data: job } = await supabase.from("ats_job_postings").select("id, title").eq("id", id).maybeSingle();
  if (!job) notFound();

  const [{ data: apps }, { data: interviews }] = await Promise.all([
    supabase
      .from("ats_applications")
      .select("id, name, pipeline_status, score")
      .eq("job_posting_id", id)
      .neq("pipeline_status", "rejeitado"),
    supabase.from("ats_interviews").select("application_id").eq("status", "vinculada").not("application_id", "is", null),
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

  return (
    <div>
      <Link href={`/vagas-admin/${id}`} className="inline-flex items-center gap-1.5 text-body-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" /> {job.title}
      </Link>
      <h1 className="mt-3 font-display text-display-md font-semibold text-fg">Relatório de finalistas</h1>
      <p className="mt-1 max-w-2xl text-body-sm text-fg-muted">
        Escolha os finalistas e a ordem. A plataforma junta num texto só os dados da vaga, a pretensão e a
        disponibilidade confirmadas, as suas anotações, a entrevista do Fathom e o currículo de cada um. Você cola no
        seu chat do Claude, junto com o PDF dos currículos, e o relatório sai no padrão Ryze. Nenhuma IA é chamada
        aqui: custo zero.
      </p>

      <div className="mt-8">
        <h2 className="font-display text-heading-sm font-semibold text-fg">Montar o pacote</h2>
        <NewReportForm jobId={id} options={options} max={MAX_REPORT_CANDIDATES} />
      </div>
    </div>
  );
}
