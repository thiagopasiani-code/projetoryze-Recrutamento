"use client";

import { useEffect, useState, useTransition } from "react";
import { X, ExternalLink, FileDown, Info, Save } from "lucide-react";
import { Select } from "@/components/ui/select";
import { STAGES, type KanbanApplication } from "./kanban-board";
import { cancelScheduledRejectionEmail, updateApplicationApproach } from "../actions";
import { WhatsAppMessages } from "./whatsapp-messages";
import { rejectionLabel, type ApplicationStatus } from "@/lib/ats/pipeline";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { SalaryFitBadge } from "@/components/ats/salary-fit-badge";
import { AiMarkdown } from "@/components/ui/ai-markdown";
import {
  AVAILABILITIES,
  BENEFITS,
  EMPLOYMENT_STATUSES,
  SOURCES,
  formatMoney,
  labelOf,
  percentChange,
} from "@/lib/ats/compensation";

interface CandidateDetailModalProps {
  application: KanbanApplication;
  jobId: string;
  salaryMin: number | null;
  salaryMax: number | null;
  jobTitle: string;
  jobCity: string | null;
  onClose: () => void;
  onStatusChange: (applicationId: string, next: ApplicationStatus) => void;
  onApproachSaved: (applicationId: string, confirmed: number | null, notes: string | null) => void;
}

function InfoItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption font-medium uppercase tracking-wide text-fg-muted">{label}</dt>
      <dd className="mt-0.5 text-body-sm text-fg">{children || "Não informado"}</dd>
    </div>
  );
}

function money(value: number | null): string | null {
  return value === null ? null : `R$ ${formatMoney(value)}`;
}

/** Pretensão confirmada e anotações da abordagem — salvas à parte do formulário do candidato. */
function ApproachForm({
  application,
  jobId,
  onSaved,
}: {
  application: KanbanApplication;
  jobId: string;
  onSaved: (confirmed: number | null, notes: string | null) => void;
}) {
  const [confirmed, setConfirmed] = useState(formatMoney(application.confirmedExpectedSalary));
  const [notes, setNotes] = useState(application.recruiterNotes ?? "");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function save() {
    setFeedback(null);
    startTransition(async () => {
      const result = await updateApplicationApproach(application.id, jobId, confirmed, notes);
      if (result.ok) {
        onSaved(result.confirmedExpectedSalary ?? null, result.recruiterNotes ?? null);
        setFeedback({ ok: true, message: "Salvo." });
      } else {
        setFeedback({ ok: false, message: result.message ?? "Não foi possível salvar." });
      }
    });
  }

  return (
    <div className="mt-6 rounded-lg border border-border p-4">
      <h3 className="font-display text-heading-sm font-semibold text-fg">Abordagem</h3>
      <p className="mt-1 text-body-sm text-fg-muted">
        O que você confirmou na conversa. A pretensão confirmada passa a valer no lugar da digitada pelo candidato.
      </p>
      <label htmlFor="confirmed_expected_salary" className="mt-3 block text-body-sm font-medium text-fg">
        Pretensão confirmada (R$/mês bruto)
      </label>
      <Input
        id="confirmed_expected_salary"
        inputMode="decimal"
        value={confirmed}
        onChange={(e) => setConfirmed(e.target.value)}
        placeholder="Ex: 3.300,00"
        className="mt-1.5 max-w-xs"
      />
      <label htmlFor="recruiter_notes" className="mt-3 block text-body-sm font-medium text-fg">
        Anotações
      </label>
      <Textarea
        id="recruiter_notes"
        rows={4}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Ex: aceita negociar benefícios; aviso prévio de 30 dias; prefere híbrido."
        className="mt-1.5"
      />
      <div className="mt-3 flex items-center gap-3">
        <Button type="button" size="sm" onClick={save} loading={isPending}>
          <Save className="h-3.5 w-3.5" />
          Salvar abordagem
        </Button>
        {feedback && (
          <span className={feedback.ok ? "text-body-sm text-accent-600" : "text-body-sm text-error"}>
            {feedback.message}
          </span>
        )}
      </div>
    </div>
  );
}

export function CandidateDetailModal({
  application,
  jobId,
  salaryMin,
  salaryMax,
  jobTitle,
  jobCity,
  onClose,
  onStatusChange,
  onApproachSaved,
}: CandidateDetailModalProps) {
  const effectiveExpected = application.confirmedExpectedSalary ?? application.expectedSalary;
  const raise = percentChange(application.currentSalary, effectiveExpected);
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-y-auto rounded-lg border border-border bg-bg-surface p-8 shadow-glow-md"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-5 top-5 text-fg-muted transition-ryze hover:text-fg"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start justify-between gap-4 pr-8">
          <div>
            <h2 className="font-display text-heading-lg font-semibold text-fg">{application.name}</h2>
            {application.candidateUserId && (
              <p className="mt-0.5 text-caption text-fg-muted">Também tem conta de candidato na Ryze</p>
            )}
          </div>
          {application.score !== null && (
            <div className="flex shrink-0 flex-col items-center rounded-lg bg-bg-surface-2 px-4 py-2 text-center">
              <span className="font-display text-display-sm font-bold leading-none text-accent-600">
                {application.score}
              </span>
              <span className="text-caption text-fg-muted">/ 100</span>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-body-sm text-fg-muted">
          <span>{application.email}</span>
          {application.phone && <span>{application.phone}</span>}
          {application.linkedinUrl && (
            <a
              href={application.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent-600 hover:underline"
            >
              LinkedIn <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {application.resumeUrl && (
            <a
              href={application.resumeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent-600 hover:underline"
            >
              <FileDown className="h-3.5 w-3.5" /> Currículo (PDF)
            </a>
          )}
        </div>

        <div className="mt-5">
          <label className="text-body-sm font-medium text-fg">Etapa do pipeline</label>
          <Select
            value={application.pipelineStatus}
            onChange={(e) => onStatusChange(application.id, e.target.value as ApplicationStatus)}
            className="mt-1.5 max-w-xs"
            aria-label="Etapa do pipeline"
          >
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>

        {application.pipelineStatus === "rejeitado" && application.rejectionReason && (
          <p className="mt-2 text-body-sm text-fg-muted">
            Motivo da rejeição: <span className="text-fg">{rejectionLabel(application.rejectionReason)}</span>
          </p>
        )}

        {application.pipelineStatus === "rejeitado" && (
          <RejectionEmailStatus
            key={`${application.id}-${application.rejectionEmailScheduledFor}-${application.rejectionEmailCancelledAt}`}
            applicationId={application.id}
            jobId={jobId}
            scheduledFor={application.rejectionEmailScheduledFor}
            cancelledAt={application.rejectionEmailCancelledAt}
          />
        )}

        <WhatsAppMessages
          key={`wa-${application.id}`}
          name={application.name}
          phone={application.phone}
          status={application.pipelineStatus}
          jobTitle={jobTitle}
          city={jobCity}
        />

        <div className="mt-6">
          <h3 className="font-display text-heading-sm font-semibold text-fg">Remuneração e disponibilidade</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-body-sm text-fg-muted">
            <SalaryFitBadge expected={effectiveExpected} ceiling={salaryMax} />
            {salaryMax !== null ? (
              <span>
                Faixa da vaga: {salaryMin !== null ? `R$ ${formatMoney(salaryMin)} a ` : "até "}R$ {formatMoney(salaryMax)}
              </span>
            ) : (
              <span>Vaga sem teto salarial cadastrado.</span>
            )}
          </div>
          <dl className="mt-3 grid gap-3 sm:grid-cols-3">
            <InfoItem label="Salário atual">{money(application.currentSalary)}</InfoItem>
            <InfoItem label="Pretensão (formulário)">{money(application.expectedSalary)}</InfoItem>
            <InfoItem label="Pretensão confirmada">{money(application.confirmedExpectedSalary)}</InfoItem>
            <InfoItem label="Aumento pedido">
              {raise !== null ? `${raise > 0 ? "+" : ""}${raise}% sobre o atual` : null}
            </InfoItem>
            <InfoItem label="Situação">{labelOf(EMPLOYMENT_STATUSES, application.employmentStatus)}</InfoItem>
            <InfoItem label="Disponibilidade">{labelOf(AVAILABILITIES, application.availability)}</InfoItem>
            <InfoItem label="Cidade">{application.city}</InfoItem>
            <InfoItem label="Canal de origem">{labelOf(SOURCES, application.source)}</InfoItem>
            <InfoItem label="Benefícios atuais">
              {application.currentBenefits.map((b) => labelOf(BENEFITS, b)).join(", ")}
            </InfoItem>
          </dl>
        </div>

        <div className="mt-6">
          <h3 className="font-display text-heading-sm font-semibold text-fg">Entrevistas (Fathom)</h3>
          {application.interviews.length === 0 ? (
            <p className="mt-1 text-body-sm text-fg-muted">
              Nenhuma entrevista gravada ligada a este candidato. Para entrar sozinha, convide o candidato pelo e-mail
              da candidatura ({application.email}).
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {application.interviews.map((i) => (
                <li key={i.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-body-sm font-medium text-fg">
                      {i.title ?? "Entrevista"}
                      {i.date && (
                        <span className="ml-2 font-normal text-fg-muted">
                          {new Date(i.date).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                        </span>
                      )}
                    </span>
                    {i.shareUrl && (
                      <a
                        href={i.shareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-body-sm text-accent-600 hover:underline"
                      >
                        Ver gravação <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {i.summary ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-body-sm text-fg-muted">Resumo do Fathom</summary>
                      <div className="mt-2">
                        <AiMarkdown content={i.summary} />
                      </div>
                    </details>
                  ) : (
                    <p className="mt-1 text-caption text-fg-muted">
                      {i.hasTranscript ? "Transcrição guardada, sem resumo." : "Sem resumo nem transcrição."}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <ApproachForm
          key={application.id}
          application={application}
          jobId={jobId}
          onSaved={(confirmed, notes) => onApproachSaved(application.id, confirmed, notes)}
        />

        {application.jobEditedAfterApplication && (
          <p className="mt-5 flex items-start gap-2 rounded-md bg-bg-surface-2 px-4 py-3 text-body-sm text-fg-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              A descrição ou os requisitos da vaga foram editados depois desta candidatura. A nota de aderência
              foi calculada com o texto anterior — compare com cautela.
            </span>
          </p>
        )}

        {application.scoreReasoning && (
          <div className="mt-6">
            <h3 className="font-display text-heading-sm font-semibold text-fg">Análise de aderência</h3>
            <p className="mt-2 text-body-md leading-relaxed text-fg">{application.scoreReasoning}</p>
          </div>
        )}

        {application.answers.length > 0 && (
          <div className="mt-6">
            <h3 className="font-display text-heading-sm font-semibold text-fg">Respostas</h3>
            <dl className="mt-3 flex flex-col gap-4">
              {application.answers.map((item, index) => (
                <div key={index}>
                  <dt className="text-body-sm font-medium text-fg">{item.question}</dt>
                  {/* Sem resposta só acontece quando a pergunta foi criada depois
                      da candidatura — deixar em branco faria parecer que o
                      candidato pulou uma pergunta obrigatória. */}
                  {item.answer === null ? (
                    <dd className="mt-1 text-body-sm italic leading-relaxed text-fg-muted">
                      Pergunta adicionada à vaga depois desta candidatura — não foi apresentada a este candidato.
                    </dd>
                  ) : (
                    <dd className="mt-1 text-body-sm leading-relaxed text-fg-muted">{item.answer}</dd>
                  )}
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

/** Mostra quando o retorno de reprovação sai e permite cancelar dentro das 24 horas. */
function RejectionEmailStatus({
  applicationId,
  jobId,
  scheduledFor,
  cancelledAt,
}: {
  applicationId: string;
  jobId: string;
  scheduledFor: string | null;
  cancelledAt: string | null;
}) {
  const [cancelled, setCancelled] = useState(Boolean(cancelledAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (cancelled) {
    return <p className="mt-1 text-body-sm text-fg-muted">Retorno por e-mail cancelado. O candidato não será avisado.</p>;
  }
  if (!scheduledFor) {
    return <p className="mt-1 text-body-sm text-fg-muted">Sem retorno por e-mail para este motivo.</p>;
  }
  const alreadySent = new Date(scheduledFor) <= new Date();
  if (alreadySent) {
    return <p className="mt-1 text-body-sm text-fg-muted">Retorno enviado em {formatDateTime(scheduledFor)}.</p>;
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-3 text-body-sm text-fg-muted">
      <span>Retorno por e-mail agendado para {formatDateTime(scheduledFor)}.</span>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const ok = await cancelScheduledRejectionEmail(applicationId, jobId);
            if (ok) setCancelled(true);
            else setError("Não foi possível cancelar. O e-mail pode já ter saído.");
          })
        }
      >
        {pending ? "Cancelando..." : "Cancelar envio"}
      </Button>
      {error && <span className="text-error">{error}</span>}
    </div>
  );
}
