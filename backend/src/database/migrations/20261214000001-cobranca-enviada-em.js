'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.agendamentos
        ADD COLUMN IF NOT EXISTS cobranca_enviada_em TIMESTAMPTZ NULL;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE public.agendamentos
        DROP COLUMN IF EXISTS cobranca_enviada_em;
    `);
  },
};
