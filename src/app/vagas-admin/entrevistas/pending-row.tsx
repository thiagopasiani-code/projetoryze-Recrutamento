"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ignoreInterview, linkInterview } from "../actions";

interface Props {
  interview: { id: string; title: string | null; shareUrl: string | null; date: string | null; emails: string[] };
  options: { id: string; label: string }[];
}

export function PendingInterviewRow({ interview, options }: Props) {
  const [applicationId, setApplicationId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <li className="rounded-xl border border-border bg-bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-fg">{interview.title ?? "Reunião sem título"}</p>
          <p className="text-caption text-fg-muted">
            {interview.date ? new Date(interview.date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : ""}
            {interview.emails.length > 0 && ` · ${interview.emails.join(", ")}`}
          </p>
        </div>
        {interview.shareUrl && (
          <a
            href={interview.shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-body-sm text-accent-600 hover:underline"
          >
            Ver no Fathom <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="min-w-64 flex-1">
          <Select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} aria-label="Candidato">
            <option value="">Escolha o candidato</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={!applicationId}
          loading={isPending}
          onClick={() =>
            startTransition(async () => {
              const r = await linkInterview(interview.id, applicationId);
              setMessage(r.message ?? null);
            })
          }
        >
          Ligar ao candidato
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          loading={isPending}
          onClick={() => startTransition(() => ignoreInterview(interview.id))}
        >
          Ignorar
        </Button>
      </div>
      {message && <p className="mt-2 text-body-sm text-fg-muted">{message}</p>}
    </li>
  );
}
