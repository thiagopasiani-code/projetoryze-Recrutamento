"use client";

import { useTransition } from "react";
import { Link2, Link2Off } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { createClientPanelLink, revokeClientPanelLink } from "../../actions";

export function ClientPanelLink({ jobId, url }: { jobId: string; url: string | null }) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className="rounded-xl border border-accent-500/40 bg-accent-500/5 p-6">
      <h2 className="font-display text-heading-sm font-semibold text-fg">Link para o cliente</h2>
      <p className="mt-1 text-body-sm text-fg-muted">
        O cliente abre sem login e vê só números: funil, total por canal, mercado x oferta sem nomes e motivos
        agrupados. Nenhum nome, contato ou currículo aparece.
      </p>
      {url ? (
        <>
          <p className="mt-3 break-all rounded-md bg-bg px-3 py-2 text-body-sm text-fg">{url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={url} label="Copiar link" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={isPending}
              onClick={() => startTransition(() => revokeClientPanelLink(jobId))}
            >
              <Link2Off className="h-3.5 w-3.5" />
              Desativar link
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={isPending}
              onClick={() => startTransition(() => createClientPanelLink(jobId))}
            >
              <Link2 className="h-3.5 w-3.5" />
              Gerar link novo (o atual deixa de funcionar)
            </Button>
          </div>
        </>
      ) : (
        <Button
          type="button"
          size="sm"
          className="mt-3"
          loading={isPending}
          onClick={() => startTransition(() => createClientPanelLink(jobId))}
        >
          <Link2 className="h-3.5 w-3.5" />
          Gerar link para o cliente
        </Button>
      )}
    </div>
  );
}
