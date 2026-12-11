-- Entrega 3 do plano de recrutamento (2026-12-11): etapa "Finalista
-- enviado", motivo de rejeição e histórico de mudanças de etapa.
-- Pode rodar mais de uma vez sem efeito colateral.

-- 1. "Entrevista RH" vira "Finalista enviado" (decisão do cliente em
-- 2026-12-10). A constraint passa a aceitar OS DOIS valores, para que a
-- versão antiga do site, que ainda estiver no ar entre esta migration e o
-- deploy, não quebre ao mover alguém para "Entrevista RH". As candidaturas
-- que estão nessa etapa são movidas para o valor novo.
alter table public.ats_applications drop constraint if exists ats_applications_pipeline_status_check;
alter table public.ats_applications
  add constraint ats_applications_pipeline_status_check
  check (pipeline_status in (
    'triagem', 'contato', 'entrevista_ryze', 'finalista_enviado', 'entrevista_rh', 'contratado', 'rejeitado'
  ));

update public.ats_applications
  set pipeline_status = 'finalista_enviado'
  where pipeline_status = 'entrevista_rh';

-- 2. Motivo da rejeição. Nullable: as rejeições anteriores não têm motivo,
-- e a obrigatoriedade é garantida pela aplicação ao mover para "Rejeitado".
alter table public.ats_applications
  add column if not exists rejection_reason text;

alter table public.ats_applications drop constraint if exists ats_applications_rejection_reason_check;
alter table public.ats_applications
  add constraint ats_applications_rejection_reason_check
  check (rejection_reason in (
    'cv_fora_do_perfil', 'experiencia_insuficiente', 'pretensao_acima', 'beneficios_atuais_melhores',
    'regime_contratacao', 'localizacao_modelo', 'sem_retorno', 'desistiu', 'aceitou_outra_oferta',
    'reprovado_entrevista_tecnico', 'reprovado_entrevista_comportamental', 'reprovado_cliente',
    'vaga_fechada', 'outro'
  ));

-- 3. Histórico de etapas: uma linha por mudança. É o que permite medir o
-- tempo em cada etapa e o funil por "etapa máxima alcançada". Mesmo padrão
-- de privacidade de `ats_applications`: RLS sem nenhuma policy, acesso só via
-- service_role.
create table if not exists public.ats_application_stage_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.ats_applications(id) on delete cascade,
  from_status text,
  to_status text not null,
  rejection_reason text,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create index if not exists ats_application_stage_events_application_idx
  on public.ats_application_stage_events (application_id, changed_at);

alter table public.ats_application_stage_events enable row level security;

-- Ponto de partida do histórico para as candidaturas já existentes. Só roda
-- para quem ainda não tem nenhum evento, então rodar de novo não duplica.
--   a) entrada em "Triagem" na data em que a candidatura chegou;
--   b) se hoje está em outra etapa, a entrada nela na data de `updated_at`.
--      Até esta entrega, `updated_at` só mudava ao trocar de etapa, então é a
--      melhor aproximação disponível da data da última mudança. As etapas
--      intermediárias que ela percorreu antes não têm registro.
with sem_historico as (
  select a.id, a.pipeline_status, a.created_at, a.updated_at, a.rejection_reason
  from public.ats_applications a
  where not exists (
    select 1 from public.ats_application_stage_events e where e.application_id = a.id
  )
)
insert into public.ats_application_stage_events (application_id, from_status, to_status, rejection_reason, changed_at)
select id, null, 'triagem', null, created_at from sem_historico
union all
select id, 'triagem', pipeline_status, rejection_reason, greatest(updated_at, created_at)
from sem_historico
where pipeline_status <> 'triagem';
