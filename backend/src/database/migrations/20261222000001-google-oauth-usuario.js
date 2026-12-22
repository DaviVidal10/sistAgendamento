'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.usuarios
        ADD COLUMN IF NOT EXISTS google_sub VARCHAR(120) NULL;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_tenant_google_sub
        ON public.usuarios (tenant_id, google_sub)
        WHERE google_sub IS NOT NULL;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS public.idx_usuarios_tenant_google_sub;

      ALTER TABLE public.usuarios
        DROP COLUMN IF EXISTS google_sub;
    `);
  },
};
