import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { PendingInterviewRow } from "./pending-row";

export const metadata = { title: "Entrevistas do Fathom — Ryze" };

const LINKABLE_STAGES = ["contato", "entrevista_ryze", "finalista_enviado", "entrevista_rh"];

/**
 * Reuniões do Fathom que chegaram sem candidato com o mesmo e-mail (0033).
 * Normalmente: candidato que usou outro e-mail no convite, ou reunião com
 * cliente. O recrutador liga ao candidato certo ou ignora.
 */
export default async function EntrevistasPendentesPage() {
  const supabase = getSupabaseAdminClient();

  const { data: pending } = await supabase
    .from("ats_interviews")
    .select("id, title, share_url, recording_start_time, invitee_emails")
    .eq("status", "pendente")
    .order("recording_start_time", { ascending: false })
    .limit(50);

  const { data: applications } = await supabase
    .from("ats_applications")
    .select("id, name, email, ats_job_postings(title)")
    .in("pipeline_status", LINKABLE_STAGES)
    .order("created_at", { ascending: false })
    .limit(300);

  const options = (applications ?? []).map((a) => {
    const job = Array.isArray(a.ats_job_postings) ? a.ats_job_postings[0] : a.ats_job_postings;
    return { id: a.id, label: `${a.name} — ${job?.title ?? "vaga"} (${a.email})` };
  });

  return (
    <div>
      <Link href="/vagas-admin" className="inline-flex items-center gap-1.5 text-body-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" /> Vagas
      </Link>
      <h1 className="mt-3 font-display text-display-md font-semibold text-fg">Entrevistas do Fathom sem candidato</h1>
      <p className="mt-1 max-w-3xl text-body-sm text-fg-muted">
        Reuniões gravadas em que nenhum convidado tem o e-mail de uma candidatura. Ligue ao candidato certo para trazer o
        resumo e a transcrição para o card, ou ignore (ex.: reunião com cliente). Do que foi dito nessas reuniões, nada é
        guardado até você ligar.
      </p>

      {(pending ?? []).length === 0 ? (
        <p className="mt-6 rounded-xl border border-border bg-bg-surface p-8 text-center text-body-sm text-fg-muted">
          Nenhuma entrevista pendente.
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {(pending ?? []).map((i) => (
            <PendingInterviewRow
              key={i.id}
              interview={{
                id: i.id,
                title: i.title,
                shareUrl: i.share_url,
                date: i.recording_start_time,
                emails: i.invitee_emails ?? [],
              }}
              options={options}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
