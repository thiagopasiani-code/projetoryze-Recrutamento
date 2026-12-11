import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { transcriptToText, verifyFathomSignature, type FathomMeeting } from "@/lib/fathom/client";

// node:crypto (HMAC) não está disponível no Edge runtime.
export const runtime = "nodejs";

/** Etapas em que uma entrevista faz sentido: preferidas ao escolher entre várias candidaturas do mesmo e-mail. */
const INTERVIEW_STAGES = new Set(["contato", "entrevista_ryze", "finalista_enviado", "entrevista_rh"]);

/**
 * Webhook "new meeting content ready" do Fathom (0033).
 *
 * 1. Confere a assinatura. Sem FATHOM_WEBHOOK_SECRET, recusa tudo.
 * 2. Ignora reunião sem nenhum convidado além de quem gravou (reunião interna).
 * 3. Procura candidatura com o e-mail de algum convidado. Achou: guarda
 *    resumo e transcrição ligados a ela. Não achou: guarda só título, data,
 *    e-mails e link, como "pendente", sem o conteúdo da conversa.
 *
 * Sempre responde 200 depois de validar a assinatura, mesmo quando decide não
 * guardar nada, para o Fathom não ficar reenviando.
 */
export async function POST(request: Request) {
  const secret = process.env.FATHOM_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[fathom] FATHOM_WEBHOOK_SECRET não configurada — webhook recusado.");
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  const valid = verifyFathomSignature(
    rawBody,
    {
      id: request.headers.get("webhook-id"),
      timestamp: request.headers.get("webhook-timestamp"),
      signature: request.headers.get("webhook-signature"),
    },
    secret
  );
  if (!valid) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let meeting: FathomMeeting;
  try {
    meeting = JSON.parse(rawBody) as FathomMeeting;
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  if (!meeting?.recording_id) {
    return NextResponse.json({ ok: true, skipped: "no recording_id" });
  }

  const recorder = meeting.recorded_by?.email?.toLowerCase() ?? null;
  const inviteeEmails = Array.from(
    new Set(
      (meeting.calendar_invitees ?? [])
        .map((i) => i.email?.trim().toLowerCase())
        .filter((e): e is string => !!e && e !== recorder)
    )
  );
  if (inviteeEmails.length === 0) {
    return NextResponse.json({ ok: true, skipped: "internal meeting" });
  }

  const supabase = getSupabaseAdminClient();

  // Comparação sem diferenciar maiúsculas. Os e-mails já vêm sem espaços; o
  // `_` (curinga do ilike) é escapado para não casar e-mail diferente.
  const filter = inviteeEmails.map((e) => `email.ilike.${e.replace(/([%_\\])/g, "\\$1")}`).join(",");
  const { data: candidates } = await supabase
    .from("ats_applications")
    .select("id, pipeline_status, created_at")
    .or(filter)
    .order("created_at", { ascending: false });

  const match =
    (candidates ?? []).find((c) => INTERVIEW_STAGES.has(c.pipeline_status)) ?? (candidates ?? [])[0] ?? null;

  const base = {
    recording_id: meeting.recording_id,
    title: meeting.meeting_title || meeting.title || null,
    share_url: meeting.share_url ?? meeting.url ?? null,
    recording_start_time: meeting.recording_start_time ?? null,
    recorded_by_email: recorder,
    invitee_emails: inviteeEmails,
    updated_at: new Date().toISOString(),
  };

  const row = match
    ? {
        ...base,
        application_id: match.id,
        status: "vinculada",
        summary_markdown: meeting.default_summary?.markdown_formatted ?? null,
        transcript_text: transcriptToText(meeting.transcript),
        linked_at: new Date().toISOString(),
      }
    : { ...base, status: "pendente" };

  // Reenvio da mesma gravação: atualiza, mas nunca desfaz uma ligação manual
  // nem tira uma reunião da lista de ignoradas.
  const { data: existing } = await supabase
    .from("ats_interviews")
    .select("id, status")
    .eq("recording_id", meeting.recording_id)
    .maybeSingle();

  if (existing && existing.status !== "pendente") {
    return NextResponse.json({ ok: true, skipped: "already handled" });
  }

  const { error } = existing
    ? await supabase.from("ats_interviews").update(row).eq("id", existing.id)
    : await supabase.from("ats_interviews").insert(row);

  if (error) {
    console.error("[fathom] falha ao gravar entrevista", error);
    return NextResponse.json({ error: "db" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, linked: !!match });
}
