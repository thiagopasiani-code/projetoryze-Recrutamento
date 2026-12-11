-- Entrega 5 do plano de recrutamento (2026-12-11): entrevistas gravadas no
-- Fathom chegam por webhook e ficam ligadas à candidatura.
--
-- O Fathom manda TODAS as reuniões gravadas, inclusive as com clientes. Por
-- isso o conteúdo (resumo e transcrição) só é guardado quando a reunião é
-- ligada a uma candidatura, pelo e-mail do convidado ou à mão. Reunião sem
-- candidato vira só uma linha "pendente" com título, data, e-mails e link,
-- para o recrutador ligar ou ignorar; nada do que foi dito nela é guardado.
--
-- RLS sem nenhuma policy (só service_role), como o resto do ATS.
create table if not exists public.ats_interviews (
  id uuid primary key default gen_random_uuid(),
  recording_id bigint not null unique,
  application_id uuid references public.ats_applications(id) on delete set null,
  status text not null default 'pendente' check (status in ('vinculada', 'pendente', 'ignorada')),
  title text,
  share_url text,
  recording_start_time timestamptz,
  recorded_by_email text,
  invitee_emails text[] not null default '{}'::text[],
  summary_markdown text,
  transcript_text text,
  linked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ats_interviews_application_idx on public.ats_interviews (application_id);
create index if not exists ats_interviews_status_idx on public.ats_interviews (status);

alter table public.ats_interviews enable row level security;
