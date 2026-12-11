"use client";

import { useMemo, useState, useTransition } from "react";
import { updateApplicationStatus } from "../actions";
import { REJECTION_REASONS, STAGES, rejectionLabel, type ApplicationStatus } from "@/lib/ats/pipeline";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CandidateDetailModal } from "./candidate-detail-modal";
import { cn } from "@/lib/utils";
import { SalaryFitBadge } from "@/components/ats/salary-fit-badge";
import { SOURCES, labelOf } from "@/lib/ats/compensation";

export interface AnswerItem {
  question: string;
  /** `null` = pergunta adicionada à vaga depois desta candidatura. */
  answer: string | null;
  addedAfterApplication?: boolean;
}

export interface InterviewItem {
  id: string;
  title: string | null;
  shareUrl: string | null;
  date: string | null;
  summary: string | null;
  hasTranscript: boolean;
}

export interface KanbanApplication {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  linkedinUrl: string | null;
  resumeUrl: string | null;
  score: number | null;
  scoreReasoning: string | null;
  pipelineStatus: ApplicationStatus;
  createdAt: string;
  candidateUserId: string | null;
  answers: AnswerItem[];
  /** Descrição/requisitos da vaga mudaram depois deste envio — a nota de aderência saiu de outra régua. */
  jobEditedAfterApplication: boolean;
  // Dados do formulário (0029) — null em candidaturas anteriores.
  city: string | null;
  employmentStatus: string | null;
  currentSalary: number | null;
  expectedSalary: number | null;
  /** Pretensão confirmada na abordagem (0030). Quando existe, é a que vale. */
  confirmedExpectedSalary: number | null;
  currentBenefits: string[];
  availability: string | null;
  source: string | null;
  recruiterNotes: string | null;
  rejectionReason: string | null;
  /** Retorno de reprovação programado (0034): data prevista e cancelamento. */
  rejectionEmailScheduledFor: string | null;
  rejectionEmailCancelledAt: string | null;
  /** Entrevistas do Fathom ligadas a esta candidatura (0033). */
  interviews: InterviewItem[];
}

// Mantido para os imports existentes (ficha do candidato).
export { STAGES };

export function KanbanBoard({
  jobId,
  applications: initialApplications,
  salaryMin,
  salaryMax,
  jobTitle,
  jobCity,
}: {
  jobId: string;
  applications: KanbanApplication[];
  salaryMin: number | null;
  salaryMax: number | null;
  jobTitle: string;
  jobCity: string | null;
}) {
  // Estado local otimista — a troca de coluna precisa parecer instantânea;
  // `revalidatePath` na Server Action já mantém o servidor consistente, mas
  // não vale a pena esperar o round-trip só pra mover o card na tela.
  const [applications, setApplications] = useState(initialApplications);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTarget, setBulkTarget] = useState<ApplicationStatus>(STAGES[0].key);
  const [, startTransition] = useTransition();

  // Mover para "Rejeitado" pede o motivo antes (0031). Enquanto o motivo não
  // é escolhido, nada muda na tela nem no banco.
  const [pendingReject, setPendingReject] = useState<string[] | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);

  function applyMove(ids: string[], next: ApplicationStatus, reason: string | null) {
    const idSet = new Set(ids);
    const previous = applications;
    setMoveError(null);
    setApplications((prev) =>
      prev.map((a) =>
        idSet.has(a.id) ? { ...a, pipelineStatus: next, rejectionReason: next === "rejeitado" ? reason : null } : a
      )
    );
    startTransition(async () => {
      try {
        const states = await Promise.all(ids.map((id) => updateApplicationStatus(id, jobId, next, reason)));
        const byId = new Map(ids.map((id, i) => [id, states[i]]));
        setApplications((prev) => prev.map((a) => (byId.has(a.id) ? { ...a, ...byId.get(a.id) } : a)));
      } catch {
        // Volta o quadro ao estado anterior em vez de mostrar uma etapa que
        // não foi salva.
        setApplications(previous);
        setMoveError("Não foi possível mover. Recarregue a página e tente de novo.");
      }
    });
  }

  function handleStatusChange(applicationId: string, next: ApplicationStatus) {
    if (next === "rejeitado") {
      setRejectReason("");
      setPendingReject([applicationId]);
      return;
    }
    applyMove([applicationId], next, null);
  }

  function confirmReject() {
    if (!pendingReject || !rejectReason) return;
    applyMove(pendingReject, "rejeitado", rejectReason);
    setPendingReject(null);
  }

  function handleApproachSaved(applicationId: string, confirmedExpectedSalary: number | null, recruiterNotes: string | null) {
    setApplications((prev) =>
      prev.map((a) => (a.id === applicationId ? { ...a, confirmedExpectedSalary, recruiterNotes } : a))
    );
  }

  function toggleSelected(applicationId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(applicationId)) next.delete(applicationId);
      else next.add(applicationId);
      return next;
    });
  }

  function applyBulkMove() {
    const ids = Array.from(selectedIds);
    setSelectedIds(new Set());
    if (bulkTarget === "rejeitado") {
      setRejectReason("");
      setPendingReject(ids);
      return;
    }
    applyMove(ids, bulkTarget, null);
  }

  const columns = useMemo(
    () => STAGES.map((stage) => ({ ...stage, items: applications.filter((a) => a.pipelineStatus === stage.key) })),
    [applications]
  );

  const selected = applications.find((a) => a.id === selectedId) ?? null;

  return (
    <div>
      {moveError && (
        <p className="mb-4 rounded-md bg-error/10 px-4 py-3 text-body-sm text-error">{moveError}</p>
      )}

      {pendingReject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm"
          onClick={() => setPendingReject(null)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-border bg-bg-surface p-6 shadow-glow-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="reject-title" className="font-display text-heading-md font-semibold text-fg">
              Motivo da rejeição
            </h2>
            <p className="mt-1 text-body-sm text-fg-muted">
              {pendingReject.length > 1
                ? `O mesmo motivo vale para os ${pendingReject.length} candidatos selecionados.`
                : "Obrigatório. É o que alimenta os motivos de descarte no painel da vaga."}
            </p>
            <Select
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="mt-4"
              aria-label="Motivo da rejeição"
              autoFocus
            >
              <option value="" disabled>
                Selecione o motivo
              </option>
              {REJECTION_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setPendingReject(null)}>
                Cancelar
              </Button>
              <Button type="button" size="sm" onClick={confirmReject} disabled={!rejectReason}>
                Rejeitar
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-accent-500/40 bg-accent-500/10 px-4 py-3">
          <span className="text-body-sm font-medium text-fg">
            {selectedIds.size} candidato{selectedIds.size > 1 ? "s" : ""} selecionado{selectedIds.size > 1 ? "s" : ""}
          </span>
          <Select
            value={bulkTarget}
            onChange={(e) => setBulkTarget(e.target.value as ApplicationStatus)}
            className="h-9 w-auto py-0 text-body-sm"
            aria-label="Mover selecionados para"
          >
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
          <Button type="button" size="sm" onClick={applyBulkMove}>
            Mover selecionados
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
            Cancelar seleção
          </Button>
        </div>
      )}

      <div className="flex gap-4 overflow-x-auto pb-4">
        {columns.map((col) => (
          <div
            key={col.key}
            className="flex w-72 shrink-0 flex-col rounded-xl border border-border bg-bg-surface"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="font-display text-body-sm font-semibold text-fg">{col.label}</span>
              <span className="rounded-full bg-bg-surface-2 px-2 py-0.5 text-caption font-medium text-fg-muted">
                {col.items.length}
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-2.5 p-3">
              {col.items.map((app) => (
                <div
                  key={app.id}
                  className="rounded-lg border border-border bg-bg p-3 transition-ryze hover:border-accent-500/50 hover:shadow-glow-sm"
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(app.id)}
                      onChange={() => toggleSelected(app.id)}
                      aria-label={`Selecionar ${app.name}`}
                      className="mt-1 h-3.5 w-3.5 shrink-0 accent-accent-500"
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(app.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") setSelectedId(app.id);
                      }}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-body-sm font-medium text-fg">{app.name}</span>
                        {app.score !== null && (
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold",
                              app.score >= 70
                                ? "bg-accent-500/15 text-accent-600"
                                : "bg-bg-surface-2 text-fg-muted"
                            )}
                          >
                            {app.score}
                          </span>
                        )}
                      </div>
                      {app.pipelineStatus === "rejeitado" && app.rejectionReason && (
                        <p className="mt-1 text-caption text-fg-muted">{rejectionLabel(app.rejectionReason)}</p>
                      )}
                      {(app.expectedSalary !== null || app.source) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <SalaryFitBadge
                            expected={app.confirmedExpectedSalary ?? app.expectedSalary}
                            ceiling={salaryMax}
                          />
                          {app.source && (
                            <span className="rounded-full bg-bg-surface-2 px-2 py-0.5 text-caption text-fg-muted">
                              {labelOf(SOURCES, app.source)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-2.5 pl-[1.375rem]">
                    <Select
                      value={app.pipelineStatus}
                      onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                      className="h-8 py-0 text-caption"
                      aria-label={`Etapa de ${app.name}`}
                    >
                      {STAGES.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              ))}
              {col.items.length === 0 && (
                <p className="px-1 py-6 text-center text-caption text-fg-muted">Nenhum candidato</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <CandidateDetailModal
          application={selected}
          onClose={() => setSelectedId(null)}
          onStatusChange={handleStatusChange}
          onApproachSaved={handleApproachSaved}
          jobId={jobId}
          salaryMin={salaryMin}
          salaryMax={salaryMax}
          jobTitle={jobTitle}
          jobCity={jobCity}
        />
      )}
    </div>
  );
}
