-- LGPD do recrutamento (plano de 10/12, decidido com o Thiago):
-- 1. Registro da data do consentimento dado no formulário de candidatura.
-- 2. Marca de anonimização: candidaturas rejeitadas sem nenhum contato há
--    24 meses têm os dados pessoais apagados por uma rotina semanal
--    (src/app/api/cron/anonimizar-candidatos). Ficam só os números
--    (etapa, motivo, pretensão, canal, datas), que alimentam o painel.
-- Só aditiva e idempotente.
alter table public.ats_applications
  add column if not exists privacy_consent_at timestamptz,
  add column if not exists anonymized_at timestamptz;

alter table public.talent_pool
  add column if not exists anonymized_at timestamptz;

create index if not exists ats_applications_retention_idx
  on public.ats_applications (pipeline_status, updated_at)
  where anonymized_at is null;
