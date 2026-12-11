/**
 * Etapas do pipeline e motivos de rejeição — fonte única para o kanban, as
 * Server Actions e o painel por vaga. Os valores batem com as constraints de
 * 0016 e 0031: mudar um aqui exige migration.
 */

export const APPLICATION_STATUSES = [
  "triagem",
  "contato",
  "entrevista_ryze",
  "finalista_enviado",
  "contratado",
  "rejeitado",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STAGES: { key: ApplicationStatus; label: string }[] = [
  { key: "triagem", label: "Triagem" },
  { key: "contato", label: "Contato" },
  { key: "entrevista_ryze", label: "Entrevista Ryze" },
  { key: "finalista_enviado", label: "Finalista enviado" },
  { key: "contratado", label: "Contratado" },
  { key: "rejeitado", label: "Rejeitado" },
];

/** Ordem no funil (Rejeitado fica fora: é um desfecho, não um degrau). */
export const FUNNEL_ORDER: Record<string, number> = {
  triagem: 1,
  contato: 2,
  entrevista_ryze: 3,
  finalista_enviado: 4,
  entrevista_rh: 4, // valor antigo, mantido só para dados anteriores a 0031
  contratado: 5,
};

/** Converte o valor antigo "entrevista_rh" (anterior a 0031) para o novo. */
export function normalizeStatus(status: string): ApplicationStatus {
  return (status === "entrevista_rh" ? "finalista_enviado" : status) as ApplicationStatus;
}

/**
 * Grupo do motivo, usado no painel do cliente: perfil (o candidato não
 * atende), mercado (salário/benefícios/regime/local da vaga não atraem),
 * candidato (a pessoa saiu do processo) e cliente/vaga.
 */
export type RejectionGroup = "perfil" | "mercado" | "candidato" | "cliente";

export const REJECTION_REASONS: { value: string; label: string; group: RejectionGroup }[] = [
  { value: "cv_fora_do_perfil", label: "CV fora do perfil técnico", group: "perfil" },
  { value: "experiencia_insuficiente", label: "Experiência insuficiente", group: "perfil" },
  { value: "reprovado_entrevista_tecnico", label: "Reprovado na entrevista Ryze (técnico)", group: "perfil" },
  { value: "reprovado_entrevista_comportamental", label: "Reprovado na entrevista Ryze (comportamental)", group: "perfil" },
  { value: "pretensao_acima", label: "Pretensão salarial acima da faixa", group: "mercado" },
  { value: "beneficios_atuais_melhores", label: "Benefícios atuais melhores que os ofertados", group: "mercado" },
  { value: "regime_contratacao", label: "Regime de contratação (CLT/PJ)", group: "mercado" },
  { value: "localizacao_modelo", label: "Localização / modelo de trabalho", group: "mercado" },
  { value: "sem_retorno", label: "Sem retorno ao contato", group: "candidato" },
  { value: "desistiu", label: "Desistiu do processo", group: "candidato" },
  { value: "aceitou_outra_oferta", label: "Aceitou outra oferta / contraproposta", group: "candidato" },
  { value: "reprovado_cliente", label: "Reprovado pelo cliente", group: "cliente" },
  { value: "vaga_fechada", label: "Vaga fechada / congelada", group: "cliente" },
  { value: "outro", label: "Outro", group: "perfil" },
];

export const REJECTION_GROUP_LABEL: Record<RejectionGroup, string> = {
  perfil: "Perfil não atende",
  mercado: "Condições da vaga (salário, benefícios, regime, local)",
  candidato: "Candidato saiu do processo",
  cliente: "Decisão do cliente / vaga",
};

export function isRejectionReason(value: unknown): value is string {
  return typeof value === "string" && REJECTION_REASONS.some((r) => r.value === value);
}

export function rejectionLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return REJECTION_REASONS.find((r) => r.value === value)?.label ?? value;
}

/** Quem saiu por conta própria não recebe e-mail de reprovação. */
export const NO_REJECTION_EMAIL_REASONS = new Set(["desistiu", "aceitou_outra_oferta"]);
