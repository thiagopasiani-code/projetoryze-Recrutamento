import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, KanbanSquare } from "lucide-react";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadJobPanel } from "@/lib/ats/panel-data";
import { JobPanelView } from "@/components/ats/job-panel-view";
import { Button } from "@/components/ui/button";
import { ClientPanelLink } from "./client-link";

export const metadata = { title: "Painel da vaga — Ryze" };

export default async function VagaPainelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getSupabaseAdminClient();

  const panel = await loadJobPanel(supabase, id);
  if (!panel) notFound();

  const { data: link } = await supabase
    .from("ats_job_client_panels")
    .select("token")
    .eq("job_posting_id", id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const host = (await headers()).get("host");
  const protocol = process.env.NODE_ENV === "development" ? "http" : "https";
  const clientUrl = link ? `${protocol}://${host}/painel-vaga/${link.token}` : null;

  return (
    <div>
      <Link href={`/vagas-admin/${id}`} className="inline-flex items-center gap-1.5 text-body-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" /> {panel.job.title}
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-display-md font-semibold text-fg">Painel da vaga</h1>
          <p className="mt-1 text-body-sm text-fg-muted">
            {[panel.job.clientName, panel.job.city].filter(Boolean).join(" · ") || "Cliente e cidade não cadastrados"}
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link href={`/vagas-admin/${id}/pipeline`}>
            <KanbanSquare className="h-4 w-4" />
            Ver pipeline
          </Link>
        </Button>
      </div>

      <div className="mt-6">
        <ClientPanelLink jobId={id} url={clientUrl} />
      </div>

      <div className="mt-6">
        <JobPanelView panel={panel} variant="interno" />
      </div>
    </div>
  );
}
