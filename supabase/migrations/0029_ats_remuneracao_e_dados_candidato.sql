-- Captação de remuneração e origem — pedido do cliente em 2026-12-11
-- (prioridade 1 do plano de recrutamento): sem faixa salarial da vaga e
-- sem pretensão/salário atual do candidato não há como comparar mercado x
-- oferta, nem saber de que canal vem cada candidatura.
--
-- Migração SÓ de acréscimos: nenhuma coluna existente é alterada, renomeada
-- ou apagada. Candidaturas antigas ficam com os campos novos em NULL ("não
-- informado") — nada é inventado retroativamente.

-- 1. Remuneração e condições da vaga.
--
-- Tabela SEPARADA de `ats_job_postings` de propósito: aquela tem policy de
-- select `using (true)` para anon (a página pública precisa ler a vaga), o
-- que deixaria o teto salarial do cliente legível por qualquer pessoa com a
-- anon key. Aqui é o padrão de `ats_job_requests`: RLS habilitada, SEM
-- NENHUMA policy, leitura/escrita sempre via service_role depois de
-- requireAdmin(). A página pública só mostra a faixa quando `show_salary`
-- estiver ligado, lendo via service_role no servidor.
create table if not exists public.ats_job_compensation (
  job_posting_id uuid primary key references public.ats_job_postings(id) on delete cascade,
  client_name text,
  city text,
  work_model text check (work_model in ('presencial', 'hibrido', 'remoto')),
  contract_type text check (contract_type in ('clt', 'pj', 'estagio', 'temporario')),
  -- Valores mensais brutos, em reais.
  salary_min numeric(10, 2),
  salary_max numeric(10, 2),
  benefits text[] not null default '{}'::text[],
  meal_allowance numeric(10, 2),
  benefits_notes text,
  show_salary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ats_job_compensation_salary_range_check
    check (salary_min is null or salary_max is null or salary_min <= salary_max)
);

alter table public.ats_job_compensation enable row level security;

-- 2. Dados do candidato informados no formulário público.
--
-- `ats_applications` já é privada (RLS sem policy), então os campos entram
-- direto nela. Todos nullable: o formulário passa a exigi-los, mas as
-- candidaturas anteriores não têm esses dados.
alter table public.ats_applications
  add column if not exists city text,
  add column if not exists employment_status text,
  add column if not exists current_salary numeric(10, 2),
  add column if not exists expected_salary numeric(10, 2),
  add column if not exists current_benefits text[],
  add column if not exists availability text,
  add column if not exists source text;

alter table public.ats_applications
  drop constraint if exists ats_applications_employment_status_check;
alter table public.ats_applications
  add constraint ats_applications_employment_status_check
  check (employment_status in ('empregado', 'desempregado', 'autonomo'));

alter table public.ats_applications
  drop constraint if exists ats_applications_availability_check;
alter table public.ats_applications
  add constraint ats_applications_availability_check
  check (availability in ('imediata', '15_dias', '30_dias', 'mais_30_dias'));

alter table public.ats_applications
  drop constraint if exists ats_applications_source_check;
alter table public.ats_applications
  add constraint ats_applications_source_check
  check (source in ('site', 'indeed', 'linkedin', 'whatsapp', 'busca_ativa', 'indicacao', 'outro'));

create index if not exists ats_applications_source_idx on public.ats_applications (source);
