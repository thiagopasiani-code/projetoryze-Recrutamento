"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, FileDown, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney, parseMoney } from "@/lib/ats/compensation";
import type { ReportCandidate, ReportContent, ReportJobInfo } from "@/lib/ats/report";
import { saveJobReport } from "../../../report-actions";

const JOB_FIELDS: { key: keyof ReportJobInfo; label: string }[] = [
  { key: "titulo", label: "Vaga" },
  { key: "cliente", label: "Cliente" },
  { key: "cidade", label: "Cidade" },
  { key: "modelo", label: "Modelo de trabalho" },
  { key: "regime", label: "Regime" },
  { key: "faixa", label: "Faixa salarial" },
  { key: "beneficios", label: "Benefícios" },
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-caption font-medium text-fg-muted">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export function ReportEditor({ jobId, reportId, initial }: { jobId: string; reportId: string; initial: ReportContent }) {
  const [content, setContent] = useState<ReportContent>(initial);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function update(next: ReportContent) {
    setContent(next);
    setDirty(true);
    setFeedback(null);
  }

  function setJob(key: keyof ReportJobInfo, value: string) {
    update({ ...content, vaga: { ...content.vaga, [key]: value } });
  }

  function setCandidate(index: number, patch: Partial<ReportCandidate>) {
    update({ ...content, candidatos: content.candidatos.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= content.candidatos.length) return;
    const next = [...content.candidatos];
    [next[index], next[target]] = [next[target], next[index]];
    update({ ...content, candidatos: next });
  }

  function remove(index: number) {
    update({ ...content, candidatos: content.candidatos.filter((_, i) => i !== index) });
  }

  function save() {
    startTransition(async () => {
      const result = await saveJobReport(jobId, reportId, content);
      const ok = result.status !== "error";
      setFeedback({ ok, text: result.message ?? (ok ? "Salvo." : "Erro ao salvar.") });
      if (ok) setDirty(false);
    });
  }

  const pdfUrl = `/vagas-admin/${jobId}/relatorio/${reportId}/pdf`;

  return (
    <div className="mt-6 space-y-8 pb-24">
      <section>
        <h2 className="font-display text-heading-sm font-semibold text-fg">1. Dados da vaga</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {JOB_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input value={content.vaga[f.key]} onChange={(e) => setJob(f.key, e.target.value)} />
            </Field>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-display text-heading-sm font-semibold text-fg">2. Resumo</h2>
        <div className="mt-3 space-y-3">
          <Field label="Abertura (caixa de contexto)">
            <Textarea rows={2} value={content.contexto} onChange={(e) => update({ ...content, contexto: e.target.value })} />
          </Field>
          <Field label="Nota comparativa">
            <Textarea
              rows={5}
              value={content.notaComparativa}
              onChange={(e) => update({ ...content, notaComparativa: e.target.value })}
            />
          </Field>
        </div>
      </section>

      <section>
        <h2 className="font-display text-heading-sm font-semibold text-fg">3. Análise individual</h2>
        <div className="mt-3 space-y-6">
          {content.candidatos.map((c, i) => (
            <div key={c.applicationId || i} className="rounded-xl border border-border bg-bg p-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-6 min-w-8 items-center justify-center rounded-full bg-ink px-2 text-caption font-bold text-accent-400">
                  {i + 1}º
                </span>
                <span className="flex-1 font-semibold text-fg">{c.nome}</span>
                <button type="button" aria-label="Subir" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 text-fg-muted disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Descer"
                  onClick={() => move(i, 1)}
                  disabled={i === content.candidatos.length - 1}
                  className="p-1 text-fg-muted disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" aria-label="Tirar do relatório" onClick={() => remove(i)} className="p-1 text-fg-muted hover:text-error">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Nome">
                  <Input value={c.nome} onChange={(e) => setCandidate(i, { nome: e.target.value })} />
                </Field>
                <Field label="Subtítulo">
                  <Input value={c.subtitulo} onChange={(e) => setCandidate(i, { subtitulo: e.target.value })} />
                </Field>
                <Field label="Formação">
                  <Input value={c.formacao} onChange={(e) => setCandidate(i, { formacao: e.target.value })} />
                </Field>
                <Field label="Experiência">
                  <Input value={c.experiencia} onChange={(e) => setCandidate(i, { experiencia: e.target.value })} />
                </Field>
                <Field label="Pretensão salarial (R$ mensal)">
                  <Input
                    inputMode="decimal"
                    defaultValue={c.pretensao !== null ? formatMoney(c.pretensao) : ""}
                    onBlur={(e) => setCandidate(i, { pretensao: parseMoney(e.target.value) })}
                  />
                </Field>
                <Field label="Disponibilidade">
                  <Input value={c.disponibilidade} onChange={(e) => setCandidate(i, { disponibilidade: e.target.value })} />
                </Field>
              </div>
              <div className="mt-3 space-y-3">
                <Field label="Perfil">
                  <Textarea rows={4} value={c.perfil} onChange={(e) => setCandidate(i, { perfil: e.target.value })} />
                </Field>
                <Field label="Aderência à vaga">
                  <Textarea rows={3} value={c.aderencia} onChange={(e) => setCandidate(i, { aderencia: e.target.value })} />
                </Field>
                <Field label="Pontos fortes (um por linha)">
                  <Textarea
                    rows={4}
                    value={c.pontosFortes.join("\n")}
                    onChange={(e) => setCandidate(i, { pontosFortes: e.target.value.split("\n") })}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
          <Button type="button" onClick={save} loading={pending} disabled={!dirty}>
            <Save className="h-4 w-4" />
            Salvar
          </Button>
          {dirty ? (
            <span className="text-body-sm text-fg-muted">Salve para o PDF sair com as mudanças.</span>
          ) : (
            <Button asChild variant="secondary">
              <a href={pdfUrl} target="_blank" rel="noopener">
                <FileDown className="h-4 w-4" />
                Baixar PDF com currículos
              </a>
            </Button>
          )}
          {feedback && (
            <span className={feedback.ok ? "text-body-sm text-accent-600" : "text-body-sm text-error"}>{feedback.text}</span>
          )}
        </div>
      </div>
    </div>
  );
}
