import type { SupabaseClient } from "@supabase/supabase-js";
import { extractPdfText } from "@/lib/pdf";
import { AVAILABILITIES, BENEFITS, CONTRACT_TYPES, EMPLOYMENT_STATUSES, WORK_MODELS, formatMoney, labelOf } from "./compensation";

/**
 * Pacote dos finalistas para o relatório (entrega 6, revisada em 2026-12-11).
 *
 * Decisão do Thiago: o relatório continua sendo escrito no Claude da
 * assinatura dele (skill ryze-relatorio-candidatos), SEM custo de API. A
 * plataforma não chama IA aqui: só junta, numa ordem pronta para colar no
 * chat, o que hoje ele copia à mão (vaga, currículo, entrevista do Fathom,
 * anotações e os fatos confirmados de pretensão e disponibilidade).
 */

export interface ReportJobInfo {
  titulo: string;
  cliente: string;
  cidade: string;
  modelo: string;
  regime: string;
  faixa: string;
  beneficios: string;
}

export const MAX_REPORT_CANDIDATES = 6;

const MAX_TRANSCRIPT_CHARS = 60_000;

// ---------------------------------------------------------------------------
// Dados de entrada
// ---------------------------------------------------------------------------

interface CandidateInput {
  applicationId: string;
  name: string;
  resumeStoragePath: string | null;
  scoreReasoning: string | null;
  city: string | null;
  employmentStatus: string | null;
  currentSalary: number | null;
  expectedSalary: number | null;
  currentBenefits: string[];
  availability: string | null;
  recruiterNotes: string | null;
  answers: { question: string; answer: string }[];
  interviews: { title: string | null; summary: string | null; transcript: string | null }[];
}

interface ReportInputs {
  job: { title: string; description: string; requirements: string };
  vaga: ReportJobInfo;
  candidates: CandidateInput[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySupabase = SupabaseClient<any>;

function benefitsLabel(values: string[] | null | undefined): string {
  return (values ?? []).map((v) => labelOf(BENEFITS, v) ?? v).join(", ");
}

export async function loadReportInputs(
  supabase: AnySupabase,
  jobId: string,
  applicationIds: string[]
): Promise<ReportInputs | null> {
  const { data: job } = await supabase
    .from("ats_job_postings")
    .select("id, title, description, requirements")
    .eq("id", jobId)
    .maybeSingle();
  if (!job) return null;

  const [{ data: comp }, { data: apps }, { data: answers }, { data: interviews }] = await Promise.all([
    supabase
      .from("ats_job_compensation")
      .select("client_name, city, work_model, contract_type, salary_min, salary_max, benefits, meal_allowance, benefits_notes")
      .eq("job_posting_id", jobId)
      .maybeSingle(),
    supabase
      .from("ats_applications")
      .select(
        "id, name, resume_storage_path, score_reasoning, city, employment_status, current_salary, expected_salary, confirmed_expected_salary, current_benefits, availability, recruiter_notes"
      )
      .eq("job_posting_id", jobId)
      .in("id", applicationIds),
    supabase
      .from("ats_application_answers")
      .select("application_id, answer, ats_job_questions(question)")
      .in("application_id", applicationIds),
    supabase
      .from("ats_interviews")
      .select("application_id, title, summary_markdown, transcript_text, recording_start_time")
      .eq("status", "vinculada")
      .in("application_id", applicationIds)
      .order("recording_start_time", { ascending: true }),
  ]);

  const byId = new Map((apps ?? []).map((a) => [a.id as string, a]));

  const faixa =
    comp?.salary_max != null
      ? `${comp.salary_min != null ? `R$ ${formatMoney(comp.salary_min)} a ` : "Até "}R$ ${formatMoney(comp.salary_max)}`
      : "";
  const beneficios = [
    benefitsLabel(comp?.benefits),
    comp?.meal_allowance != null ? `VR/VA R$ ${formatMoney(comp.meal_allowance)}` : "",
    comp?.benefits_notes ?? "",
  ]
    .filter(Boolean)
    .join(" · ");

  const candidates: CandidateInput[] = [];
  for (const id of applicationIds) {
    const a = byId.get(id);
    if (!a) continue;
    candidates.push({
      applicationId: id,
      name: a.name,
      resumeStoragePath: a.resume_storage_path,
      scoreReasoning: a.score_reasoning,
      city: a.city,
      employmentStatus: a.employment_status,
      currentSalary: a.current_salary,
      expectedSalary: a.confirmed_expected_salary ?? a.expected_salary,
      currentBenefits: a.current_benefits ?? [],
      availability: a.availability,
      recruiterNotes: a.recruiter_notes,
      answers: (answers ?? [])
        .filter((r) => r.application_id === id)
        .map((r) => {
          const q = r.ats_job_questions as unknown as { question?: string } | { question?: string }[] | null;
          const question = Array.isArray(q) ? q[0]?.question : q?.question;
          return { question: question ?? "Pergunta", answer: r.answer as string };
        }),
      interviews: (interviews ?? [])
        .filter((i) => i.application_id === id)
        .map((i) => ({ title: i.title, summary: i.summary_markdown, transcript: i.transcript_text })),
    });
  }

  return {
    job: { title: job.title, description: job.description ?? "", requirements: job.requirements ?? "" },
    vaga: {
      titulo: job.title,
      cliente: comp?.client_name ?? "",
      cidade: comp?.city ?? "",
      modelo: labelOf(WORK_MODELS, comp?.work_model) ?? "",
      regime: labelOf(CONTRACT_TYPES, comp?.contract_type) ?? "",
      faixa,
      beneficios,
    },
    candidates,
  };
}

async function resumeText(supabase: AnySupabase, path: string | null): Promise<string> {
  if (!path) return "";
  try {
    const { data } = await supabase.storage.from("ats-resumes").download(path);
    if (!data) return "";
    return await extractPdfText(new Uint8Array(await data.arrayBuffer()));
  } catch (err) {
    console.error("[ats] falha ao ler currículo para o relatório", err);
    return "";
  }
}

// ---------------------------------------------------------------------------
// Pacote em texto
// ---------------------------------------------------------------------------

function line(label: string, value: string | null | undefined): string | null {
  return value && value.trim() ? `- ${label}: ${value}` : null;
}

export async function buildReportPackage(
  supabase: AnySupabase,
  jobId: string,
  applicationIds: string[]
): Promise<string | null> {
  const inputs = await loadReportInputs(supabase, jobId, applicationIds);
  if (!inputs || inputs.candidates.length === 0) return null;
  const cvs = await Promise.all(inputs.candidates.map((c) => resumeText(supabase, c.resumeStoragePath)));
  const v = inputs.vaga;

  const out: (string | null)[] = [
    `Monte o relatório comparativo de candidatos da Ryze no padrão da skill ryze-relatorio-candidatos, com os ${inputs.candidates.length} finalistas abaixo, na ordem em que estão listados.`,
    "Pretensão salarial, disponibilidade e dados da vaga já foram confirmados pelo recrutador: use exatamente como estão. Os currículos originais em PDF vão anexados à parte.",
    "",
    "# VAGA",
    line("Vaga", v.titulo),
    line("Cliente", v.cliente),
    line("Cidade", v.cidade),
    line("Modelo de trabalho", v.modelo),
    line("Regime", v.regime),
    line("Faixa salarial", v.faixa),
    line("Benefícios", v.beneficios),
    "",
    "## Descrição",
    inputs.job.description,
    "",
    "## Requisitos",
    inputs.job.requirements,
  ];

  inputs.candidates.forEach((c, i) => {
    out.push(
      "",
      "=".repeat(60),
      `# CANDIDATO ${i + 1}: ${c.name}`,
      "",
      "## Dados confirmados",
      line("Pretensão salarial (mensal)", c.expectedSalary !== null ? `R$ ${formatMoney(c.expectedSalary)}` : "a confirmar"),
      line("Salário atual", c.currentSalary !== null ? `R$ ${formatMoney(c.currentSalary)}` : null),
      line("Benefícios atuais", benefitsLabel(c.currentBenefits)),
      line("Situação atual", labelOf(EMPLOYMENT_STATUSES, c.employmentStatus)),
      line("Disponibilidade", labelOf(AVAILABILITIES, c.availability)),
      line("Cidade", c.city)
    );
    if (c.recruiterNotes) out.push("", "## Anotações do recrutador", c.recruiterNotes);
    if (c.answers.length) out.push("", "## Respostas às perguntas da vaga", ...c.answers.map((a) => `- ${a.question}: ${a.answer}`));
    if (c.scoreReasoning) out.push("", "## Avaliação de aderência da triagem", c.scoreReasoning);
    c.interviews.forEach((iv, n) => {
      const label = iv.title || `Entrevista ${n + 1}`;
      if (iv.summary) out.push("", `## Resumo da entrevista (${label})`, iv.summary);
      if (iv.transcript) out.push("", `## Transcrição da entrevista (${label})`, iv.transcript.slice(0, MAX_TRANSCRIPT_CHARS));
    });
    if (!c.interviews.length) out.push("", "(Sem entrevista do Fathom ligada a este candidato.)");
    out.push("", "## Currículo (texto extraído do PDF)", cvs[i] || "(texto do currículo não legível; usar o PDF anexo)");
  });

  return out
    .filter((l): l is string => l !== null)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
