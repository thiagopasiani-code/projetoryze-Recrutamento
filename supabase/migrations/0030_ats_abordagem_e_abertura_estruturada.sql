-- Entrega 2 do plano de recrutamento (2026-12-11). Só acréscimos, todos
-- nullable; pode rodar mais de uma vez sem efeito colateral.

-- 1. O que o recrutador descobre na abordagem (WhatsApp/telefone). A
-- pretensão que o candidato digitou no formulário (`expected_salary`) fica
-- intacta; a confirmada na conversa é guardada à parte e, quando existe,
-- é a que vale nas comparações com o teto da vaga.
alter table public.ats_applications
  add column if not exists confirmed_expected_salary numeric(10, 2),
  add column if not exists recruiter_notes text,
  add column if not exists recruiter_notes_updated_at timestamptz;

-- 2. Abertura de vaga com faixa salarial e benefícios estruturados, no mesmo
-- formato de `ats_job_compensation` (0029) — ao converter a abertura em
-- vaga, os valores vêm preenchidos. Os campos de texto livre que já existiam
-- (`salary_composition`, `benefits`, `bonus`) continuam como estão.
alter table public.ats_job_requests
  add column if not exists city text,
  add column if not exists work_model text,
  add column if not exists contract_type text,
  add column if not exists salary_min numeric(10, 2),
  add column if not exists salary_max numeric(10, 2),
  add column if not exists benefit_items text[],
  add column if not exists meal_allowance numeric(10, 2);

alter table public.ats_job_requests
  drop constraint if exists ats_job_requests_work_model_check;
alter table public.ats_job_requests
  add constraint ats_job_requests_work_model_check
  check (work_model in ('presencial', 'hibrido', 'remoto'));

alter table public.ats_job_requests
  drop constraint if exists ats_job_requests_contract_type_check;
alter table public.ats_job_requests
  add constraint ats_job_requests_contract_type_check
  check (contract_type in ('clt', 'pj', 'estagio', 'temporario'));

alter table public.ats_job_requests
  drop constraint if exists ats_job_requests_salary_range_check;
alter table public.ats_job_requests
  add constraint ats_job_requests_salary_range_check
  check (salary_min is null or salary_max is null or salary_min <= salary_max);
