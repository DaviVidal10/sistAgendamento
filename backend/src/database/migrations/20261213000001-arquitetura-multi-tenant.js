'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS public.tenants (
        id SERIAL PRIMARY KEY,
        nome VARCHAR(150) NOT NULL,
        slug VARCHAR(80) NOT NULL UNIQUE,
        tipo VARCHAR(20) NOT NULL DEFAULT 'autonomo'
          CHECK (tipo IN ('autonomo', 'clinica')),
        ativo BOOLEAN NOT NULL DEFAULT TRUE,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

      INSERT INTO public.tenants (nome, slug, tipo, ativo)
      SELECT
        COALESCE(
          (SELECT NULLIF(TRIM(nome_clinica), '') FROM public.configuracoes_clinica ORDER BY id ASC LIMIT 1),
          'sistAgendamento'
        ),
        'padrao',
        'autonomo',
        TRUE
      WHERE NOT EXISTS (SELECT 1 FROM public.tenants WHERE slug = 'padrao');

      ALTER TABLE public.usuarios
        ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES public.tenants(id) ON DELETE RESTRICT;
      ALTER TABLE public.servicos
        ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES public.tenants(id) ON DELETE RESTRICT;
      ALTER TABLE public.horarios_disponiveis
        ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES public.tenants(id) ON DELETE RESTRICT;
      ALTER TABLE public.agendamentos
        ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES public.tenants(id) ON DELETE RESTRICT;
      ALTER TABLE public.configuracoes_clinica
        ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES public.tenants(id) ON DELETE RESTRICT;

      DO $$
      DECLARE
        v_default_tenant_id INTEGER;
        constraint_rec RECORD;
      BEGIN
        SELECT id INTO v_default_tenant_id
        FROM public.tenants
        WHERE slug = 'padrao'
        ORDER BY id ASC
        LIMIT 1;

        UPDATE public.usuarios SET tenant_id = v_default_tenant_id WHERE tenant_id IS NULL;
        UPDATE public.servicos SET tenant_id = v_default_tenant_id WHERE tenant_id IS NULL;
        UPDATE public.horarios_disponiveis SET tenant_id = v_default_tenant_id WHERE tenant_id IS NULL;
        UPDATE public.agendamentos SET tenant_id = v_default_tenant_id WHERE tenant_id IS NULL;
        UPDATE public.configuracoes_clinica SET tenant_id = v_default_tenant_id WHERE tenant_id IS NULL;

        EXECUTE format('ALTER TABLE public.usuarios ALTER COLUMN tenant_id SET DEFAULT %s', v_default_tenant_id);
        EXECUTE format('ALTER TABLE public.servicos ALTER COLUMN tenant_id SET DEFAULT %s', v_default_tenant_id);
        EXECUTE format('ALTER TABLE public.horarios_disponiveis ALTER COLUMN tenant_id SET DEFAULT %s', v_default_tenant_id);
        EXECUTE format('ALTER TABLE public.agendamentos ALTER COLUMN tenant_id SET DEFAULT %s', v_default_tenant_id);
        EXECUTE format('ALTER TABLE public.configuracoes_clinica ALTER COLUMN tenant_id SET DEFAULT %s', v_default_tenant_id);

        ALTER TABLE public.usuarios ALTER COLUMN tenant_id SET NOT NULL;
        ALTER TABLE public.servicos ALTER COLUMN tenant_id SET NOT NULL;
        ALTER TABLE public.horarios_disponiveis ALTER COLUMN tenant_id SET NOT NULL;
        ALTER TABLE public.agendamentos ALTER COLUMN tenant_id SET NOT NULL;
        ALTER TABLE public.configuracoes_clinica ALTER COLUMN tenant_id SET NOT NULL;

        -- Remove unicidade global de email em usuarios para permitir isolamento por tenant
        FOR constraint_rec IN
          SELECT c.conname
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE n.nspname = 'public'
            AND t.relname = 'usuarios'
            AND c.contype = 'u'
            AND pg_get_constraintdef(c.oid) = 'UNIQUE (email)'
        LOOP
          EXECUTE format(
            'ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS %I',
            constraint_rec.conname
          );
        END LOOP;

        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          WHERE t.relname = 'usuarios'
            AND c.conname = 'usuarios_tenant_email_unique'
        ) THEN
          ALTER TABLE public.usuarios
            ADD CONSTRAINT usuarios_tenant_email_unique UNIQUE (tenant_id, email);
        END IF;

        -- Atualiza unicidade de horario para (tenant_id, data, hora_inicio, hora_fim)
        FOR constraint_rec IN
          SELECT c.conname
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE n.nspname = 'public'
            AND t.relname = 'horarios_disponiveis'
            AND c.contype = 'u'
            AND pg_get_constraintdef(c.oid) = 'UNIQUE (data, hora_inicio, hora_fim)'
        LOOP
          EXECUTE format(
            'ALTER TABLE public.horarios_disponiveis DROP CONSTRAINT IF EXISTS %I',
            constraint_rec.conname
          );
        END LOOP;

        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          WHERE t.relname = 'horarios_disponiveis'
            AND c.conname = 'horario_unico_por_tenant'
        ) THEN
          ALTER TABLE public.horarios_disponiveis
            ADD CONSTRAINT horario_unico_por_tenant UNIQUE (tenant_id, data, hora_inicio, hora_fim);
        END IF;

        -- Garante 1 registro de configuração por tenant
        DELETE FROM public.configuracoes_clinica a
        USING public.configuracoes_clinica b
        WHERE a.tenant_id = b.tenant_id
          AND a.id > b.id;

        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          WHERE t.relname = 'configuracoes_clinica'
            AND c.conname = 'configuracoes_clinica_tenant_unique'
        ) THEN
          ALTER TABLE public.configuracoes_clinica
            ADD CONSTRAINT configuracoes_clinica_tenant_unique UNIQUE (tenant_id);
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS idx_usuarios_tenant_tipo
        ON public.usuarios (tenant_id, tipo, ativo);
      CREATE INDEX IF NOT EXISTS idx_servicos_tenant_ativo
        ON public.servicos (tenant_id, ativo);
      CREATE INDEX IF NOT EXISTS idx_horarios_tenant_data_status
        ON public.horarios_disponiveis (tenant_id, data, status);
      CREATE INDEX IF NOT EXISTS idx_agendamentos_tenant_horario
        ON public.agendamentos (tenant_id, horario_id);
      CREATE INDEX IF NOT EXISTS idx_agendamentos_tenant_cliente
        ON public.agendamentos (tenant_id, cliente_id);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS public.idx_agendamentos_tenant_cliente;
      DROP INDEX IF EXISTS public.idx_agendamentos_tenant_horario;
      DROP INDEX IF EXISTS public.idx_horarios_tenant_data_status;
      DROP INDEX IF EXISTS public.idx_servicos_tenant_ativo;
      DROP INDEX IF EXISTS public.idx_usuarios_tenant_tipo;

      ALTER TABLE public.configuracoes_clinica
        DROP CONSTRAINT IF EXISTS configuracoes_clinica_tenant_unique;
      ALTER TABLE public.horarios_disponiveis
        DROP CONSTRAINT IF EXISTS horario_unico_por_tenant;
      ALTER TABLE public.usuarios
        DROP CONSTRAINT IF EXISTS usuarios_tenant_email_unique;

      ALTER TABLE public.horarios_disponiveis
        ADD CONSTRAINT horario_unico UNIQUE (data, hora_inicio, hora_fim);
      ALTER TABLE public.usuarios
        ADD CONSTRAINT usuarios_email_key UNIQUE (email);

      ALTER TABLE public.configuracoes_clinica DROP COLUMN IF EXISTS tenant_id;
      ALTER TABLE public.agendamentos DROP COLUMN IF EXISTS tenant_id;
      ALTER TABLE public.horarios_disponiveis DROP COLUMN IF EXISTS tenant_id;
      ALTER TABLE public.servicos DROP COLUMN IF EXISTS tenant_id;
      ALTER TABLE public.usuarios DROP COLUMN IF EXISTS tenant_id;

      DROP TABLE IF EXISTS public.tenants;
    `);
  },
};
