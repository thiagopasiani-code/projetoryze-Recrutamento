import type { SupabaseClient } from "@supabase/supabase-js";
import { buildInsights, computeJobPanel, median, normalizeRoleTitle, type HistoryRow, type JobPanel } from "./panel";
import { ceilingFit } from "./compensation";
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
  jobId: string,
  options: { internal: boolean } = { internal: true }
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

  const panel = computeJobPanel(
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

  panel.history = await loadSimilarJobs(supabase, jobId, job.title, compensation?.city ?? null);
  panel.insights = buildInsights(panel, options.internal);
  return panel;
}

/**
 * Vagas anteriores do mesmo cargo (título sem o nível), para comparar a
 * pretensão desta vaga com o histórico da Ryze. Só números agregados.
 */
async function loadSimilarJobs(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  jobId: string,
  title: string,
  city: string | null
): Promise<HistoryRow[]> {
  const role = normalizeRoleTitle(title);
  if (!role) return [];

  const { data: jobs } = await supabase.from("ats_job_postings").select("id, title, created_at").neq("id", jobId);
  const similar = (jobs ?? []).filter((j) => {
    const other = normalizeRoleTitle(j.title);
    return other && (other === role || other.includes(role) || role.includes(other));
  });
  if (similar.length === 0) return [];

  const ids = similar.map((j) => j.id as string);
  const [{ data: comps }, { data: apps }] = await Promise.all([
    supabase.from("ats_job_compensation").select("job_posting_id, client_name, city, salary_max").in("job_posting_id", ids),
    supabase
      .from("ats_applications")
      .select("job_posting_id, expected_salary, confirmed_expected_salary")
      .in("job_posting_id", ids),
  ]);
  const compById = new Map((comps ?? []).map((c) => [c.job_posting_id as string, c]));
  const norm = (c: string | null | undefined) => (c ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  return similar
    .map((j) => {
      const comp = compById.get(j.id);
      const values = (apps ?? [])
        .filter((a) => a.job_posting_id === j.id)
        .map((a) => (a.confirmed_expected_salary ?? a.expected_salary) as number | null)
        .filter((v): v is number => v !== null);
      const ceiling = (comp?.salary_max as number | null) ?? null;
      const fits = values.map((v) => ceilingFit(v, ceiling)).filter((f) => f !== "sem_dado");
      return {
        jobId: j.id as string,
        title: j.title as string,
        clientName: (comp?.client_name as string | null) ?? null,
        city: (comp?.city as string | null) ?? null,
        createdAt: j.created_at as string,
        salaryMax: ceiling,
        informed: values.length,
        medianExpected: median(values),
        pctAboveCeiling: fits.length ? Math.round((fits.filter((f) => f !== "dentro").length / fits.length) * 100) : null,
        sameCity: Boolean(city) && norm(comp?.city) === norm(city),
      } satisfies HistoryRow;
    })
    .filter((h) => h.informed > 0)
    .sort((a, b) => Number(b.sameCity) - Number(a.sameCity) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 8);
}
