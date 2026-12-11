-- Entrega 4 do plano de recrutamento (2026-12-11): link do painel da vaga
-- para o cliente, sem login (decisão do cliente em 2026-12-10).
--
-- Um link por vaga. O token é longo e aleatório; "revogar" marca
-- `revoked_at` e o link para de abrir na hora. Gerar de novo cria outro
-- token, então um link antigo que vazou nunca volta a funcionar.
--
-- RLS sem nenhuma policy, como as outras tabelas internas do ATS: a página
-- pública lê por token via service_role no servidor, e ela só mostra números
-- agregados, nunca nome, contato ou currículo de candidato.
create table if not exists public.ats_job_client_panels (
  id uuid primary key default gen_random_uuid(),
  job_posting_id uuid not null references public.ats_job_postings(id) on delete cascade,
  token text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists ats_job_client_panels_job_idx on public.ats_job_client_panels (job_posting_id);

alter table public.ats_job_client_panels enable row level security;
