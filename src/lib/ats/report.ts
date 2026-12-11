import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStructuredJson, type StructuredJsonResult } from "@/lib/ai/client";
import { extractPdfText } from "@/lib/pdf";
import {
  AVAILABILITIES,
  BENEFITS,
  CONTRACT_TYPES,
  WORK_MODELS,
  formatMoney,
  labelOf,
} from "./compensation";

/**
 * Relatório comparativo dos finalistas (entrega 6, 2026-12-11).
 *
 * Divisão de responsabilidades, seguindo as regras editoriais já fechadas
 * com o Thiago no padrão de relatórios da Ryze:
 * - Fatos (nome, pretensão, disponibilidade, dados da vaga) vêm do banco,
 *   do que o recrutador confirmou. A IA nunca escreve esses campos.
 * - A IA escreve só o texto de análise (perfil, aderência, pontos fortes,
 *   nota comparativa), a partir de currículo + entrevista + anotações.
 * - Tudo fica editável antes de virar PDF.
 */

export interface ReportCandidate {
  applicationId: string;
  nome: string;
  subtitulo: string;
  formacao: string;
  experiencia: string;
  disponibilidade: string;
  pretensao: number | null;
  perfil: string;
  aderencia: string;
  pontosFortes: string[];
}

export interface ReportJobInfo {
  titulo: string;
  cliente: string;
  cidade: string;
  modelo: string;
  regime: string;
  faixa: string;
  beneficios: string;
}

export interface ReportContent {
  vaga: ReportJobInfo;
  contexto: string;
  candidatos: ReportCandidate[];
  notaComparativa: string;
}

export const MAX_REPORT_CANDIDATES = 6;

const MAX_TRANSCRIPT_CHARS = 30_000;
const MAX_SUMMARY_CHARS = 8_000;

// ---------------------------------------------------------------------------
// Leitura e normalização do conteúdo salvo (jsonb)
// ---------------------------------------------------------------------------

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function normalizeReportContent(raw: unknown): ReportContent {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const vaga = (obj.vaga && typeof obj.vaga === "object" ? obj.vaga : {}) as Record<string, unknown>;
  const candidatos = Array.isArray(obj.candidatos) ? obj.candidatos : [];
  return {
    vaga: {
      titulo: str(vaga.titulo),
      cliente: str(vaga.cliente),
      cidade: str(vaga.cidade),
      modelo: str(vaga.modelo),
      regime: str(vaga.regime),
      faixa: str(vaga.faixa),
      beneficios: str(vaga.beneficios),
    },
    contexto: str(obj.contexto),
    notaComparativa: str(obj.notaComparativa),
    candidatos: candidatos.map((c) => {
      const o = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
      return {
        applicationId: str(o.applicationId),
        nome: str(o.nome),
        subtitulo: str(o.subtitulo),
        formacao: str(o.formacao),
        experiencia: str(o.experiencia),
        disponibilidade: str(o.disponibilidade),
        pretensao: num(o.pretensao),
        perfil: str(o.perfil),
        aderencia: str(o.aderencia),
        pontosFortes: Array.isArray(o.pontosFortes) ? o.pontosFortes.map(str).filter(Boolean) : [],
      };
    }),
  };
}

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
// Geração pela IA
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `Você é consultor(a) sênior de recrutamento da Ryze Consultoria em RH e escreve o relatório comparativo dos finalistas de uma vaga, que será enviado ao cliente (a empresa contratante). Escreva em português do Brasil, em tom profissional, claro e objetivo.

Regras obrigatórias:
- Use apenas o que está no material de cada candidato (currículo, entrevista, respostas, anotações do recrutador). Não invente experiências, números, empresas ou cursos.
- Não editorialize além do que o candidato disse. Não presuma motivos de saída ou de mudança de emprego que não foram confirmados.
- Nunca mencione idade, estado civil, filhos, saúde, religião, orientação sexual, etnia ou outros dados pessoais sensíveis, mesmo que apareçam no material.
- Não escreva sobre salário, pretensão, benefícios ou disponibilidade: esses dados entram no relatório a partir do sistema.
- Não faça críticas a padrão de trocas de emprego.
- O resumo da entrevista pode estar em inglês: escreva tudo em português.
- As anotações do recrutador têm prioridade sobre a sua leitura do currículo quando houver diferença.

Campos de cada candidato:
- subtitulo: cargo atual ou mais recente e um diferencial, em uma linha (até 90 caracteres).
- formacao: formação principal, curta (ex.: "Ciências Contábeis (UFES)"). Vazio se não houver informação.
- experiencia: tempo de experiência relevante para a vaga, curto (ex.: "8 anos em contas a pagar"). Vazio se não for possível afirmar.
- perfil: 1 parágrafo (3 a 5 frases) com a trajetória profissional relevante para a vaga.
- aderencia: 1 parágrafo (2 a 4 frases) sobre o encaixe com os requisitos da vaga, citando evidências.
- pontos_fortes: 3 a 5 itens curtos, cada um com uma evidência concreta.

Campos gerais:
- contexto: 1 a 2 frases que abrem o relatório (quantos finalistas, como foram avaliados).
- nota_comparativa: 1 parágrafo comparando os finalistas na ordem de classificação informada e explicando, com base no material, o que distingue cada um. Respeite a ordem de classificação definida pelo recrutador.`;

const REPORT_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["contexto", "nota_comparativa", "candidatos"],
  properties: {
    contexto: { type: "string" },
    nota_comparativa: { type: "string" },
    candidatos: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["application_id", "subtitulo", "formacao", "experiencia", "perfil", "aderencia", "pontos_fortes"],
        properties: {
          application_id: { type: "string" },
          subtitulo: { type: "string" },
          formacao: { type: "string" },
          experiencia: { type: "string" },
          perfil: { type: "string" },
          aderencia: { type: "string" },
          pontos_fortes: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

function candidateBlock(c: CandidateInput, rank: number, cv: string): string {
  const parts: string[] = [`### ${rank}º colocado: ${c.name}`, `application_id: ${c.applicationId}`];
  parts.push(`\n#### Currículo\n${cv || "(currículo sem texto legível)"}`);
  if (c.scoreReasoning) parts.push(`\n#### Avaliação automática de aderência (triagem)\n${c.scoreReasoning}`);
  if (c.answers.length) {
    parts.push(`\n#### Respostas às perguntas da vaga\n${c.answers.map((a) => `- ${a.question}: ${a.answer}`).join("\n")}`);
  }
  if (c.recruiterNotes) parts.push(`\n#### Anotações do recrutador\n${c.recruiterNotes}`);
  c.interviews.forEach((iv, i) => {
    const label = iv.title ? `${iv.title}` : `Entrevista ${i + 1}`;
    if (iv.summary) parts.push(`\n#### Resumo da entrevista (${label})\n${iv.summary.slice(0, MAX_SUMMARY_CHARS)}`);
    if (iv.transcript) parts.push(`\n#### Transcrição da entrevista (${label})\n${iv.transcript.slice(0, MAX_TRANSCRIPT_CHARS)}`);
  });
  if (!c.interviews.length) parts.push("\n(Sem entrevista gravada vinculada.)");
  return parts.join("\n");
}

export interface GeneratedReport {
  content: ReportContent;
  ai: Pick<StructuredJsonResult, "provider" | "model" | "usage">;
}

export async function generateReportContent(
  supabase: AnySupabase,
  jobId: string,
  applicationIds: string[]
): Promise<GeneratedReport> {
  const inputs = await loadReportInputs(supabase, jobId, applicationIds);
  if (!inputs || inputs.candidates.length === 0) throw new Error("Nenhum candidato encontrado para o relatório.");

  const cvs = await Promise.all(inputs.candidates.map((c) => resumeText(supabase, c.resumeStoragePath)));

  const user = [
    `## Vaga: ${inputs.job.title}`,
    inputs.vaga.cliente ? `Cliente: ${inputs.vaga.cliente}` : "",
    inputs.vaga.cidade ? `Cidade: ${inputs.vaga.cidade}` : "",
    `\n### Descrição\n${inputs.job.description}`,
    `\n### Requisitos\n${inputs.job.requirements}`,
    `\n## Finalistas, na ordem de classificação definida pelo recrutador (${inputs.candidates.length})`,
    ...inputs.candidates.map((c, i) => candidateBlock(c, i + 1, cvs[i])),
    "\nEscreva o relatório. Devolva um item em `candidatos` para cada finalista, na mesma ordem, com o mesmo application_id.",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await generateStructuredJson({
    system: SYSTEM_PROMPT,
    user,
    schemaName: "relatorio_finalistas",
    schema: REPORT_SCHEMA,
  });

  const data = result.data as {
    contexto?: string;
    nota_comparativa?: string;
    candidatos?: {
      application_id?: string;
      subtitulo?: string;
      formacao?: string;
      experiencia?: string;
      perfil?: string;
      aderencia?: string;
      pontos_fortes?: string[];
    }[];
  };
  const aiById = new Map((data.candidatos ?? []).map((c) => [c.application_id, c]));

  const content: ReportContent = {
    vaga: inputs.vaga,
    contexto: data.contexto ?? "",
    notaComparativa: data.nota_comparativa ?? "",
    candidatos: inputs.candidates.map((c, i) => {
      const ai = aiById.get(c.applicationId) ?? data.candidatos?.[i] ?? {};
      return {
        applicationId: c.applicationId,
        nome: c.name,
        subtitulo: ai.subtitulo ?? "",
        formacao: ai.formacao ?? "",
        experiencia: ai.experiencia ?? "",
        disponibilidade: labelOf(AVAILABILITIES, c.availability) ?? "",
        pretensao: c.expectedSalary,
        perfil: ai.perfil ?? "",
        aderencia: ai.aderencia ?? "",
        pontosFortes: (ai.pontos_fortes ?? []).filter(Boolean),
      };
    }),
  };

  return { content, ai: { provider: result.provider, model: result.model, usage: result.usage } };
}
