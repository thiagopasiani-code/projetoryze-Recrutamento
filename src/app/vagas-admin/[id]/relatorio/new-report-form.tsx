"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ClipboardCopy, FileDown, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getReportPackage } from "../../report-actions";

export interface ReportCandidateOption {
  id: string;
  name: string;
  stage: string;
  order: number;
  score: number;
  hasInterview: boolean;
  preselected: boolean;
}

export function NewReportForm({ jobId, options, max }: { jobId: string; options: ReportCandidateOption[]; max: number }) {
  // `selected` guarda a ordem de classificação (1º, 2º, 3º...).
  const [selected, setSelected] = useState<string[]>(() => options.filter((o) => o.preselected).slice(0, max).map((o) => o.id));
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const byId = new Map(options.map((o) => [o.id, o]));

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= max ? prev : [...prev, id]));
  }

  function move(index: number, delta: number) {
    setSelected((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function loadPackage(then: (text: string) => Promise<void> | void) {
    setError(null);
    setFeedback(null);
    startTransition(async () => {
      const result = await getReportPackage(jobId, selected);
      if (!result.ok || !result.text) {
        setError(result.message ?? "Erro ao montar o pacote.");
        return;
      }
      await then(result.text);
    });
  }

  function copyPackage() {
    loadPackage(async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        setFeedback("Pacote copiado. Cole no seu chat do Claude e anexe o PDF dos currículos.");
      } catch {
        setError("O navegador bloqueou a cópia. Use \"Baixar pacote\".");
      }
    });
  }

  function downloadPackage() {
    loadPackage((text) => {
      const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "pacote-finalistas.txt";
      a.click();
      URL.revokeObjectURL(url);
      setFeedback("Pacote baixado.");
    });
  }

  if (options.length === 0) {
    return <p className="mt-2 text-body-sm text-fg-muted">Nenhum candidato ativo nesta vaga.</p>;
  }

  return (
    <div className="mt-3 grid gap-6 lg:grid-cols-2">
      <div>
        <p className="text-body-sm font-medium text-fg">1. Escolha os finalistas (até {max})</p>
        <ul className="mt-2 max-h-96 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-bg">
          {options.map((o) => (
            <li key={o.id}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-bg-surface">
                <input type="checkbox" checked={selected.includes(o.id)} onChange={() => toggle(o.id)} className="h-4 w-4" />
                <span className="flex-1 text-body-sm text-fg">{o.name}</span>
                {o.hasInterview && (
                  <span className="flex items-center gap-1 text-caption text-fg-muted" title="Tem entrevista do Fathom">
                    <Video className="h-3.5 w-3.5" /> entrevista
                  </span>
                )}
                <span className="text-caption text-fg-muted">{o.stage}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="text-body-sm font-medium text-fg">2. Ordem no relatório</p>
        {selected.length === 0 ? (
          <p className="mt-2 text-body-sm text-fg-muted">Nenhum candidato escolhido.</p>
        ) : (
          <ol className="mt-2 space-y-2">
            {selected.map((id, i) => (
              <li key={id} className="flex items-center gap-3 rounded-lg border border-border bg-bg px-3 py-2">
                <span className="inline-flex h-6 min-w-8 items-center justify-center rounded-full bg-ink px-2 text-caption font-bold text-accent-400">
                  {i + 1}º
                </span>
                <span className="flex-1 text-body-sm text-fg">{byId.get(id)?.name}</span>
                {!byId.get(id)?.hasInterview && <span className="text-caption text-fg-muted">sem entrevista</span>}
                <button type="button" aria-label="Subir" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 text-fg-muted disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Descer"
                  onClick={() => move(i, 1)}
                  disabled={i === selected.length - 1}
                  className="p-1 text-fg-muted disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" onClick={copyPackage} loading={pending} disabled={selected.length === 0}>
            <ClipboardCopy className="h-4 w-4" />
            Copiar pacote para o Claude
          </Button>
          <Button type="button" variant="secondary" onClick={downloadPackage} disabled={pending || selected.length === 0}>
            <FileDown className="h-4 w-4" />
            Baixar pacote (.txt)
          </Button>
          <Button asChild variant="ghost">
            <a
              href={selected.length ? `/vagas-admin/${jobId}/relatorio/curriculos?ids=${selected.join(",")}` : undefined}
              aria-disabled={selected.length === 0}
            >
              <FileDown className="h-4 w-4" />
              Baixar currículos (1 PDF)
            </a>
          </Button>
        </div>
        {feedback && <p className="mt-3 text-body-sm text-accent-600">{feedback}</p>}
        {error && <p className="mt-3 text-body-sm text-error">{error}</p>}
      </div>
    </div>
  );
}
