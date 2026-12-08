-- Fase 3: Adiciona campo opcional de telefone/WhatsApp na tabela usuarios
-- Compatível com PostgreSQL local e Supabase

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS telefone VARCHAR(30);
