import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadJobPanel } from "@/lib/ats/panel-data";
import { JobPanelView } from "@/components/ats/job-panel-view";

export const metadata: Metadata = {
  title: "Painel da vaga — Ryze",
  robots: { index: false, follow: false },
};

// Sempre do banco: o cliente precisa ver o número do dia, e um link
// desativado tem de parar de abrir na hora.
export const dynamic = "force-dynamic";

/**
 * Painel da vaga para o cliente, aberto por link sem login (0032). Só números
 * agregados (ver JobPanelView variant="cliente"). Token inexistente ou
 * desativado = 404, sem dizer qual dos dois.
 */
export default async function PainelClientePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();

  const supabase = getSupabaseAdminClient();
  const { data: link } = await supabase
    .from("ats_job_client_panels")
    .select("job_posting_id")
    .eq("token", token)
    .is("revoked_at", null)
    .maybeSingle();
  if (!link) notFound();

  const panel = await loadJobPanel(supabase, link.job_posting_id, { internal: false });
  if (!panel) notFound();

  const updatedAt = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

  return (
    <div className="light min-h-screen bg-bg text-fg">
      <div className="mx-auto max-w-5xl px-5 py-10">
        <Link href="/" aria-label="Ryze — início">
          <Logo size="md" />
        </Link>
        <h1 className="mt-6 font-display text-display-md font-semibold text-fg">{panel.job.title}</h1>
        <p className="mt-1 text-body-sm text-fg-muted">
          {[panel.job.clientName, panel.job.city].filter(Boolean).join(" · ")}
          {panel.job.clientName || panel.job.city ? " · " : ""}Atualizado em {updatedAt}
        </p>
        <div className="mt-8">
          <JobPanelView panel={panel} variant="cliente" />
        </div>
        <p className="mt-8 text-caption text-fg-muted">
          Painel gerado pela Ryze Consultoria. Os dados de candidatos são tratados conforme a LGPD: este painel mostra
          apenas números agregados.
        </p>
      </div>
    </div>
  );
}
