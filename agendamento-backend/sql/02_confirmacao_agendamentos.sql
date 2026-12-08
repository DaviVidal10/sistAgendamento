-- Fase 5: Adiciona status de confirmação de presença e token público de 1 clique
-- Compatível com PostgreSQL local (13+) e Supabase

ALTER TABLE agendamentos
ADD COLUMN IF NOT EXISTS confirmacao_status VARCHAR(20) NOT NULL DEFAULT 'aguardando';

ALTER TABLE agendamentos
ADD COLUMN IF NOT EXISTS token_confirmacao UUID DEFAULT gen_random_uuid();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agendamentos_confirmacao_status_check'
  ) THEN
    ALTER TABLE agendamentos
    ADD CONSTRAINT agendamentos_confirmacao_status_check
    CHECK (confirmacao_status IN ('aguardando', 'confirmado', 'remarcar'));
  END IF;
END $$;

UPDATE agendamentos
SET token_confirmacao = gen_random_uuid()
WHERE token_confirmacao IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_agendamentos_token_confirmacao
ON agendamentos (token_confirmacao)
WHERE token_confirmacao IS NOT NULL;
