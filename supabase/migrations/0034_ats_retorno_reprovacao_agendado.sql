-- Entrega 7 do plano de recrutamento (2026-12-11): o e-mail de reprovação
-- (0020) passa a sair 24 horas depois da mudança para "Rejeitado", com
-- opção de cancelar, e com texto conforme o motivo (0031).
--
-- `rejection_email_sent_at` (0020) continua sendo a marca de "já foi
-- programado/enviado". Se o envio for cancelado antes da hora, a marca é
-- limpa, para que uma rejeição futura possa programar outro.
alter table public.ats_applications
  add column if not exists rejection_email_id text,
  add column if not exists rejection_email_scheduled_for timestamptz,
  add column if not exists rejection_email_cancelled_at timestamptz;
