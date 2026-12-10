'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS perfis_usuario (
        id SERIAL PRIMARY KEY,
        nome VARCHAR(50) NOT NULL UNIQUE,
        descricao VARCHAR(255),
        ativo BOOLEAN NOT NULL DEFAULT TRUE,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO perfis_usuario (nome, descricao, ativo)
      VALUES
        ('admin', 'Administrador / Profissional da clínica', TRUE),
        ('cliente', 'Paciente / Cliente do sistema', TRUE)
      ON CONFLICT (nome) DO NOTHING;

      CREATE TABLE IF NOT EXISTS usuarios (
        id SERIAL PRIMARY KEY,
        nome VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        senha_hash TEXT NOT NULL,
        tipo VARCHAR(20) NOT NULL DEFAULT 'cliente' CHECK (tipo IN ('admin', 'cliente')),
        perfil_usuario_id INTEGER REFERENCES perfis_usuario(id) ON DELETE SET NULL,
        ativo BOOLEAN NOT NULL DEFAULT TRUE,
        telefone VARCHAR(30),
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE usuarios
        ADD COLUMN IF NOT EXISTS perfil_usuario_id INTEGER REFERENCES perfis_usuario(id) ON DELETE SET NULL;
      ALTER TABLE usuarios
        ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE usuarios
        ADD COLUMN IF NOT EXISTS telefone VARCHAR(30);

      UPDATE usuarios u
      SET perfil_usuario_id = p.id
      FROM perfis_usuario p
      WHERE u.perfil_usuario_id IS NULL
        AND p.nome = u.tipo;

      CREATE TABLE IF NOT EXISTS servicos (
        id SERIAL PRIMARY KEY,
        nome VARCHAR(120) NOT NULL,
        descricao TEXT,
        duracao_minutos INTEGER NOT NULL CHECK (duracao_minutos >= 10 AND duracao_minutos <= 480),
        valor_centavos INTEGER NOT NULL DEFAULT 0 CHECK (valor_centavos >= 0),
        ativo BOOLEAN NOT NULL DEFAULT TRUE,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS horarios_disponiveis (
        id SERIAL PRIMARY KEY,
        data DATE NOT NULL,
        hora_inicio TIME NOT NULL,
        hora_fim TIME NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'livre'
          CHECK (status IN ('livre', 'pendente', 'ocupado', 'cancelado')),
        grupo_recorrencia_id UUID,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT horario_unico UNIQUE (data, hora_inicio, hora_fim)
      );

      CREATE TABLE IF NOT EXISTS agendamentos (
        id SERIAL PRIMARY KEY,
        horario_id INTEGER NOT NULL REFERENCES horarios_disponiveis(id) ON DELETE CASCADE,
        cliente_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        servico_id INTEGER REFERENCES servicos(id) ON DELETE SET NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pendente'
          CHECK (status IN ('pendente', 'aprovado', 'recusado')),
        confirmacao_status VARCHAR(20) NOT NULL DEFAULT 'aguardando'
          CHECK (confirmacao_status IN ('aguardando', 'confirmado', 'remarcar')),
        presenca_status VARCHAR(20) NOT NULL DEFAULT 'pendente'
          CHECK (presenca_status IN ('pendente', 'concluida', 'falta')),
        token_confirmacao UUID DEFAULT gen_random_uuid(),
        mensagem_admin TEXT,
        nota_privada TEXT,
        nota_atualizada_em TIMESTAMPTZ,
        valor_cobrado_centavos INTEGER CHECK (valor_cobrado_centavos IS NULL OR valor_cobrado_centavos >= 0),
        pagamento_status VARCHAR(20) NOT NULL DEFAULT 'pendente'
          CHECK (pagamento_status IN ('pendente', 'pago', 'isento')),
        forma_pagamento VARCHAR(30)
          CHECK (forma_pagamento IS NULL OR forma_pagamento IN ('pix', 'dinheiro', 'cartao', 'transferencia', 'outro')),
        pago_em TIMESTAMPTZ,
        recorrente BOOLEAN NOT NULL DEFAULT FALSE,
        atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Garante idempotência para bancos v1 existentes (ex.: Supabase em produção)
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS servico_id INTEGER REFERENCES servicos(id) ON DELETE SET NULL;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS confirmacao_status VARCHAR(20) NOT NULL DEFAULT 'aguardando';
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS presenca_status VARCHAR(20) NOT NULL DEFAULT 'pendente';
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS token_confirmacao UUID DEFAULT gen_random_uuid();
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS mensagem_admin TEXT;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS nota_privada TEXT;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS nota_atualizada_em TIMESTAMPTZ;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS valor_cobrado_centavos INTEGER;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS pagamento_status VARCHAR(20) NOT NULL DEFAULT 'pendente';
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS forma_pagamento VARCHAR(30);
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS pago_em TIMESTAMPTZ;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS recorrente BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE agendamentos
        ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();

      UPDATE agendamentos
      SET token_confirmacao = gen_random_uuid()
      WHERE token_confirmacao IS NULL;

      CREATE TABLE IF NOT EXISTS configuracoes_clinica (
        id SERIAL PRIMARY KEY,
        nome_clinica VARCHAR(150) NOT NULL DEFAULT 'sistAgendamento',
        modelo_cobranca VARCHAR(20) NOT NULL DEFAULT 'mensal'
          CHECK (modelo_cobranca IN ('mensal', 'por_sessao')),
        momento_cobranca VARCHAR(20) NOT NULL DEFAULT 'pos_sessao'
          CHECK (momento_cobranca IN ('pos_sessao', 'agendamento')),
        cobrar_falta BOOLEAN NOT NULL DEFAULT FALSE,
        chave_pix VARCHAR(180),
        mensagem_fechamento TEXT NOT NULL DEFAULT 'Olá {paciente}, tudo bem? Segue o fechamento de {mes} referente às {qtd} sessão(ões) nos dias {datas}. Valor total: {total}.{pix}',
        atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO configuracoes_clinica (
        nome_clinica, modelo_cobranca, momento_cobranca, cobrar_falta
      )
      SELECT 'sistAgendamento', 'mensal', 'pos_sessao', FALSE
      WHERE NOT EXISTS (SELECT 1 FROM configuracoes_clinica);

      -- Índices para performance em chaves estrangeiras e consultas frequentes
      CREATE INDEX IF NOT EXISTS idx_usuarios_perfil_usuario_id ON usuarios (perfil_usuario_id);
      CREATE INDEX IF NOT EXISTS idx_horarios_data_status ON horarios_disponiveis (data, status);
      CREATE INDEX IF NOT EXISTS idx_horarios_grupo_recorrencia ON horarios_disponiveis (grupo_recorrencia_id) WHERE grupo_recorrencia_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_agendamentos_horario_id ON agendamentos (horario_id);
      CREATE INDEX IF NOT EXISTS idx_agendamentos_cliente_id ON agendamentos (cliente_id);
      CREATE INDEX IF NOT EXISTS idx_agendamentos_servico_id ON agendamentos (servico_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_agendamentos_token_confirmacao
        ON agendamentos (token_confirmacao)
        WHERE token_confirmacao IS NOT NULL;

      -- Segurança Supabase: habilitar RLS em todas as tabelas do schema public
      ALTER TABLE perfis_usuario ENABLE ROW LEVEL SECURITY;
      ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
      ALTER TABLE servicos ENABLE ROW LEVEL SECURITY;
      ALTER TABLE horarios_disponiveis ENABLE ROW LEVEL SECURITY;
      ALTER TABLE agendamentos ENABLE ROW LEVEL SECURITY;
      ALTER TABLE configuracoes_clinica ENABLE ROW LEVEL SECURITY;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS agendamentos CASCADE;
      DROP TABLE IF EXISTS horarios_disponiveis CASCADE;
      DROP TABLE IF EXISTS servicos CASCADE;
      DROP TABLE IF EXISTS configuracoes_clinica CASCADE;
      DROP TABLE IF EXISTS usuarios CASCADE;
      DROP TABLE IF EXISTS perfis_usuario CASCADE;
    `);
  },
};