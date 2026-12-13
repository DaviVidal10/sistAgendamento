'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.configuracoes_clinica
        ADD COLUMN IF NOT EXISTS antecedencia_minima_minutos INTEGER NOT NULL DEFAULT 120;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          WHERE t.relname = 'configuracoes_clinica'
            AND c.conname = 'configuracoes_clinica_antecedencia_check'
        ) THEN
          ALTER TABLE public.configuracoes_clinica
            ADD CONSTRAINT configuracoes_clinica_antecedencia_check
            CHECK (antecedencia_minima_minutos >= 0 AND antecedencia_minima_minutos <= 10080);
        END IF;
      END $$;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.configuracoes_clinica
        DROP CONSTRAINT IF EXISTS configuracoes_clinica_antecedencia_check;

      ALTER TABLE public.configuracoes_clinica
        DROP COLUMN IF EXISTS antecedencia_minima_minutos;
    `);
  },
};
