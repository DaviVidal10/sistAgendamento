-- Schema completo do sistAgendamento para Supabase / PostgreSQL (13+)
-- Execute este script uma única vez no SQL Editor do Supabase (banco novo).
-- Se o banco já existir com as tabelas antigas, execute apenas:
--   01_add_telefone_usuarios.sql
--   02_confirmacao_agendamentos.sql

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('admin', 'cliente')),
  telefone VARCHAR(30),
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS horarios_disponiveis (
  id SERIAL PRIMARY KEY,
  data DATE NOT NULL,
  hora_inicio TIME NOT NULL,
  hora_fim TIME NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'livre'
    CHECK (status IN ('livre', 'pendente', 'ocupado', 'cancelado')),
  grupo_recorrencia_id UUID,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT horario_unico UNIQUE (data, hora_inicio, hora_fim)
);

CREATE TABLE IF NOT EXISTS agendamentos (
  id SERIAL PRIMARY KEY,
  horario_id INTEGER NOT NULL REFERENCES horarios_disponiveis(id) ON DELETE CASCADE,
  cliente_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'aprovado', 'recusado')),
  confirmacao_status VARCHAR(20) NOT NULL DEFAULT 'aguardando'
    CHECK (confirmacao_status IN ('aguardando', 'confirmado', 'remarcar')),
  token_confirmacao UUID DEFAULT gen_random_uuid(),
  mensagem_admin TEXT,
  recorrente BOOLEAN NOT NULL DEFAULT FALSE,
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agendamentos_token_confirmacao
ON agendamentos (token_confirmacao)
WHERE token_confirmacao IS NOT NULL;
