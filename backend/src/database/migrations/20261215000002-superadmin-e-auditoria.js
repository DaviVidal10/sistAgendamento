'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      INSERT INTO public.perfis_usuario (nome, descricao, ativo)
      VALUES ('superadmin', 'Administrador global da plataforma Atendly', TRUE)
      ON CONFLICT (nome) DO NOTHING;

      DO $$
      DECLARE
        constraint_rec RECORD;
      BEGIN
        FOR constraint_rec IN
          SELECT c.conname
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE n.nspname = 'public'
            AND t.relname = 'usuarios'
            AND c.contype = 'c'
            AND pg_get_constraintdef(c.oid) ILIKE '%tipo%'
        LOOP
          EXECUTE format('ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS %I', constraint_rec.conname);
        END LOOP;

        ALTER TABLE public.usuarios
          ADD CONSTRAINT usuarios_tipo_check
          CHECK (tipo IN ('superadmin', 'admin', 'cliente'));
      END $$;

      CREATE TABLE IF NOT EXISTS public.logs_auditoria (
        id SERIAL PRIMARY KEY,
        ator_usuario_id INTEGER NULL REFERENCES public.usuarios(id) ON DELETE SET NULL,
        tenant_id_alvo INTEGER NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
        acao VARCHAR(80) NOT NULL,
        entidade VARCHAR(60) NOT NULL,
        entidade_id INTEGER NULL,
        detalhes JSONB NULL,
        ip VARCHAR(64) NULL,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_logs_auditoria_criado_em
        ON public.logs_auditoria (criado_em DESC);

      CREATE INDEX IF NOT EXISTS idx_logs_auditoria_tenant_alvo
        ON public.logs_auditoria (tenant_id_alvo);

      ALTER TABLE public.logs_auditoria ENABLE ROW LEVEL SECURITY;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS public.logs_auditoria;
    `);
  },
};
