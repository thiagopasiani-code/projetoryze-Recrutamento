/**
 * Remuneração da vaga e dados salariais/de origem do candidato — fonte única
 * das opções usadas nos formulários (admin e público) e da validação nas
 * Server Actions. Os valores (`value`) são os mesmos das constraints de
 * 0029_ats_remuneracao_e_dados_candidato.sql: mudar um aqui exige migration.
 */

export interface Option<T extends string = string> {
  value: T;
  label: string;
}

export const WORK_MODELS = [
  { value: "presencial", label: "Presencial" },
  { value: "hibrido", label: "Híbrido" },
  { value: "remoto", label: "Remoto" },
] as const satisfies readonly Option[];

export const CONTRACT_TYPES = [
  { value: "clt", label: "CLT" },
  { value: "pj", label: "PJ" },
  { value: "estagio", label: "Estágio" },
  { value: "temporario", label: "Temporário" },
] as const satisfies readonly Option[];

/** Benefícios — mesma lista para "o que a vaga oferece" e "o que o candidato tem hoje". */
export const BENEFITS = [
  { value: "vr_va", label: "VR / VA" },
  { value: "plano_saude", label: "Plano de saúde" },
  { value: "plano_odonto", label: "Plano odontológico" },
  { value: "vale_transporte", label: "Vale-transporte" },
  { value: "bonus_plr", label: "Bônus / PLR" },
  { value: "seguro_vida", label: "Seguro de vida" },
] as const satisfies readonly Option[];

export const EMPLOYMENT_STATUSES = [
  { value: "empregado", label: "Empregado(a)" },
  { value: "desempregado", label: "Desempregado(a)" },
  { value: "autonomo", label: "Autônomo(a) / PJ" },
] as const satisfies readonly Option[];

export const AVAILABILITIES = [
  { value: "imediata", label: "Imediata" },
  { value: "15_dias", label: "Em até 15 dias" },
  { value: "30_dias", label: "Em até 30 dias" },
  { value: "mais_30_dias", label: "Mais de 30 dias" },
] as const satisfies readonly Option[];

/**
 * Canal de origem da candidatura. Chega pelo link (`?origem=indeed`) ou, sem
 * ele, pela pergunta "Como soube da vaga?". `site` = link sem origem, ou o
 * candidato escolheu "Site da Ryze".
 */
export const SOURCES = [
  { value: "site", label: "Site da Ryze" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "indeed", label: "Indeed" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "busca_ativa", label: "Busca ativa" },
  { value: "indicacao", label: "Indicação" },
  { value: "outro", label: "Outro" },
] as const satisfies readonly Option[];

/** Canais que ganham link próprio na página da vaga (admin). */
export const TRACKED_SOURCES = ["indeed", "linkedin", "whatsapp", "busca_ativa", "indicacao"] as const;

export type Source = (typeof SOURCES)[number]["value"];

function oneOf<T extends string>(options: readonly Option<T>[], raw: unknown): T | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  return options.some((o) => o.value === value) ? (value as T) : null;
}

export function parseSource(raw: unknown): Source | null {
  return oneOf(SOURCES, raw);
}

export function labelOf(options: readonly Option[], value: string | null | undefined): string | null {
  if (!value) return null;
  return options.find((o) => o.value === value)?.label ?? value;
}

/**
 * Lê um valor em reais digitado à mão: "3500", "3.500", "3.500,00",
 * "R$ 3500,5", "3500.50". `null` se vazio ou ilegível.
 *
 * Regra: com vírgula, ela é o separador decimal e os pontos são milhar. Sem
 * vírgula, um ponto seguido de exatamente 3 dígitos no fim é milhar ("3.500");
 * qualquer outro ponto é decimal ("3500.5").
 */
export function parseMoney(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  let s = raw.replace(/[^\d.,]/g, "");
  if (!s) return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

/** Faixa aceita para salário mensal — barra valor anual digitado por engano ou dígito a mais. */
export const MONEY_MIN = 300;
export const MONEY_MAX = 200_000;

export function isPlausibleMonthly(value: number): boolean {
  return value >= MONEY_MIN && value <= MONEY_MAX;
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function parseBenefits(raw: FormDataEntryValue[]): string[] {
  const allowed = new Set<string>(BENEFITS.map((b) => b.value));
  return Array.from(new Set(raw.map(String).filter((b) => allowed.has(b))));
}

// --- Vaga --------------------------------------------------------------------

export interface JobCompensation {
  client_name: string | null;
  city: string | null;
  work_model: string | null;
  contract_type: string | null;
  salary_min: number | null;
  salary_max: number | null;
  benefits: string[];
  meal_allowance: number | null;
  benefits_notes: string | null;
  show_salary: boolean;
}

export const JOB_COMPENSATION_COLUMNS =
  "client_name, city, work_model, contract_type, salary_min, salary_max, benefits, meal_allowance, benefits_notes, show_salary";

type CompensationParse = { ok: true; value: JobCompensation } | { ok: false; message: string };

/**
 * Lê o bloco "Remuneração e condições" do formulário de vaga (criar ou
 * editar). `benefitsField` existe porque o formulário de abertura de vaga já
 * tem um campo de texto chamado `benefits`.
 */
export function parseJobCompensation(formData: FormData, benefitsField = "benefits"): CompensationParse {
  const text = (name: string) => String(formData.get(name) || "").trim() || null;

  const salaryMinRaw = text("salary_min");
  const salaryMaxRaw = text("salary_max");
  const mealRaw = text("meal_allowance");
  const salary_min = parseMoney(salaryMinRaw);
  const salary_max = parseMoney(salaryMaxRaw);
  const meal_allowance = parseMoney(mealRaw);

  if ((salaryMinRaw && salary_min === null) || (salaryMaxRaw && salary_max === null) || (mealRaw && meal_allowance === null)) {
    return { ok: false, message: "Confira os valores em reais da remuneração (ex: 3.500,00)." };
  }
  for (const v of [salary_min, salary_max]) {
    if (v !== null && !isPlausibleMonthly(v)) {
      return { ok: false, message: "A faixa salarial deve ser o valor mensal bruto, entre R$ 300 e R$ 200.000." };
    }
  }
  if (salary_min !== null && salary_max !== null && salary_min > salary_max) {
    return { ok: false, message: "O salário mínimo da faixa está maior que o máximo." };
  }

  return {
    ok: true,
    value: {
      client_name: text("client_name"),
      city: text("city"),
      work_model: oneOf(WORK_MODELS, formData.get("work_model")),
      contract_type: oneOf(CONTRACT_TYPES, formData.get("contract_type")),
      salary_min,
      salary_max,
      benefits: parseBenefits(formData.getAll(benefitsField)),
      meal_allowance,
      benefits_notes: text("benefits_notes"),
      show_salary: formData.get("show_salary") === "on",
    },
  };
}

// --- Candidatura -----------------------------------------------------------

export interface ApplicationCandidateData {
  city: string;
  employment_status: string;
  current_salary: number;
  expected_salary: number;
  current_benefits: string[];
  availability: string;
  source: Source;
}

type CandidateParse = { ok: true; value: ApplicationCandidateData } | { ok: false; message: string };

/** Lê e valida os campos de remuneração/origem do formulário público de candidatura. */
export function parseApplicationCandidateData(formData: FormData): CandidateParse {
  const city = String(formData.get("city") || "").trim();
  const employment_status = oneOf(EMPLOYMENT_STATUSES, formData.get("employment_status"));
  const availability = oneOf(AVAILABILITIES, formData.get("availability"));
  const source = parseSource(formData.get("source"));
  const current_salary = parseMoney(formData.get("current_salary"));
  const expected_salary = parseMoney(formData.get("expected_salary"));

  if (!city || !employment_status || !availability || !source) {
    return { ok: false, message: "Preencha cidade, situação atual, disponibilidade e como soube da vaga." };
  }
  if (current_salary === null || expected_salary === null) {
    return { ok: false, message: "Informe o salário atual (ou o último) e a pretensão salarial, em reais por mês." };
  }
  if (!isPlausibleMonthly(current_salary) || !isPlausibleMonthly(expected_salary)) {
    return {
      ok: false,
      message: "Informe os salários como valor mensal bruto (ex: 3.500,00), não anual.",
    };
  }

  return {
    ok: true,
    value: {
      city,
      employment_status,
      current_salary,
      expected_salary,
      current_benefits: parseBenefits(formData.getAll("current_benefits")),
      availability,
      source,
    },
  };
}

// --- Comparação com o teto -------------------------------------------------

export type CeilingFit = "dentro" | "ate_10" | "acima_10" | "sem_dado";

/** Até o teto = dentro; até 10% acima = negociável; mais que isso = fora. */
export function ceilingFit(expected: number | null, ceiling: number | null): CeilingFit {
  if (expected === null || ceiling === null || ceiling <= 0) return "sem_dado";
  if (expected <= ceiling) return "dentro";
  if (expected <= ceiling * 1.1) return "ate_10";
  return "acima_10";
}

export const CEILING_FIT_LABEL: Record<CeilingFit, string> = {
  dentro: "Dentro da faixa",
  ate_10: "Até 10% acima do teto",
  acima_10: "Mais de 10% acima do teto",
  sem_dado: "Sem dado para comparar",
};

/** Variação percentual de `from` para `to`, arredondada. `null` sem dado. */
export function percentChange(from: number | null, to: number | null): number | null {
  if (from === null || to === null || from <= 0) return null;
  return Math.round(((to - from) / from) * 100);
}

/** Campos estruturados da abertura de vaga (0030), no formato das colunas de `ats_job_requests`. */
export function parseJobRequestCompensation(formData: FormData):
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; message: string } {
  const parsed = parseJobCompensation(formData, "benefit_items");
  if (!parsed.ok) return parsed;
  const c = parsed.value;
  return {
    ok: true,
    value: {
      city: c.city,
      work_model: c.work_model,
      contract_type: c.contract_type,
      salary_min: c.salary_min,
      salary_max: c.salary_max,
      benefit_items: c.benefits,
      meal_allowance: c.meal_allowance,
    },
  };
}
