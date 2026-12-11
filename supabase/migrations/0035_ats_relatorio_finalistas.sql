-- Entrega 6 do plano de recrutamento (2026-12-11): relatório comparativo dos
-- finalistas gerado na plataforma (rascunho por IA, revisão do Thiago, PDF no
-- padrão Ryze com os currículos anexados).
--
-- Só aditiva e idempotente. Tabela privada: RLS ligado e nenhuma policy, ou
-- seja, só o service_role (área /vagas-admin) lê e escreve. O cliente recebe
-- o PDF, nunca acesso a esta tabela.
create table if not exists public.ats_job_reports (
  id uuid primary key default gen_random_uuid(),
  job_posting_id uuid not null references public.ats_job_postings(id) on delete cascade,
  -- Candidaturas na ordem de classificação (1º, 2º, 3º...).
  application_ids uuid[] not null default '{}',
  -- Texto do relatório (rascunho da IA, depois editado pelo recrutador).
  content jsonb not null default '{}'::jsonb,
  ai_provider text,
  ai_model text,
  generated_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ats_job_reports_job_idx on public.ats_job_reports (job_posting_id, created_at desc);

alter table public.ats_job_reports enable row level security;

-- Telemetria de custo de IA: nova feature 'ats_report'.
alter table public.ai_usage_log drop constraint if exists ai_usage_log_feature_check;
alter table public.ai_usage_log
  add constraint ai_usage_log_feature_check
  check (feature in ('resume', 'linkedin', 'interview', 'ats', 'ats_report'));
