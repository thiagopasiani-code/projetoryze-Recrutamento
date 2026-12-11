import type { SupabaseClient } from "@supabase/supabase-js";
import { computeJobPanel, type JobPanel } from "./panel";
import { normalizeStatus } from "./pipeline";

/**
 * Carrega tudo o que o painel de uma vaga precisa e devolve os números
 * calculados. Usa o cliente service_role: quem chama é responsável por
 * checar o acesso (requireAdmin() no painel interno, token válido no do
 * cliente). Retorna `null` se a vaga não existe.
 */
export async function loadJobPanel(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  jobId: string
): Promise<JobPanel | null> {
  const { data: job } = await supabase
    .from("ats_job_postings")
    .select("id, title, created_at")
    .eq("id", jobId)
    .maybeSingle();
  if (!job) return null;

  const [{ data: compensation }, { data: applications }] = await Promise.all([
    supabase
      .from("ats_job_compensation")
      .select("client_name, city, salary_min, salary_max")
      .eq("job_posting_id", jobId)
      .maybeSingle(),
    supabase
      .from("ats_applications")
      .select(
        "id, name, source, pipeline_status, rejection_reason, expected_salary, confirmed_expected_salary, current_salary, created_at"
      )
      .eq("job_posting_id", jobId),
  ]);

  const ids = (applications ?? []).map((a) => a.id);
  const { data: events } =
    ids.length > 0
      ? await supabase
          .from("ats_application_stage_events")
          .select("application_id, to_status, changed_at")
          .in("application_id", ids)
      : { data: [] };

  return computeJobPanel(
    {
      title: job.title,
      createdAt: job.created_at,
      clientName: compensation?.client_name ?? null,
      city: compensation?.city ?? null,
      salaryMin: compensation?.salary_min ?? null,
      salaryMax: compensation?.salary_max ?? null,
    },
    (applications ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      source: a.source,
      pipelineStatus: normalizeStatus(a.pipeline_status),
      rejectionReason: a.rejection_reason,
      expectedSalary: a.expected_salary,
      confirmedExpectedSalary: a.confirmed_expected_salary,
      currentSalary: a.current_salary,
      createdAt: a.created_at,
    })),
    (events ?? []).map((e) => ({ applicationId: e.application_id, toStatus: e.to_status, changedAt: e.changed_at }))
  );
}
