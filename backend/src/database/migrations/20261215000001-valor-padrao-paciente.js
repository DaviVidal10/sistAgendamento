'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.usuarios
        ADD COLUMN IF NOT EXISTS valor_sessao_padrao_centavos INTEGER NULL;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          WHERE t.relname = 'usuarios'
            AND c.conname = 'usuarios_valor_sessao_padrao_check'
        ) THEN
          ALTER TABLE public.usuarios
            ADD CONSTRAINT usuarios_valor_sessao_padrao_check
            CHECK (
              valor_sessao_padrao_centavos IS NULL
              OR (valor_sessao_padrao_centavos >= 0 AND valor_sessao_padrao_centavos <= 100000000)
            );
        END IF;
      END $$;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.usuarios
        DROP CONSTRAINT IF EXISTS usuarios_valor_sessao_padrao_check;

      ALTER TABLE public.usuarios
        DROP COLUMN IF EXISTS valor_sessao_padrao_centavos;
    `);
  },
};
