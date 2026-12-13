'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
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
            AND t.relname = 'horarios_disponiveis'
            AND c.contype = 'c'
            AND pg_get_constraintdef(c.oid) ILIKE '%status%'
        LOOP
          EXECUTE format(
            'ALTER TABLE public.horarios_disponiveis DROP CONSTRAINT IF EXISTS %I',
            constraint_rec.conname
          );
        END LOOP;
      END $$;

      ALTER TABLE public.horarios_disponiveis
        ADD CONSTRAINT horarios_disponiveis_status_check
        CHECK (status IN ('livre', 'pendente', 'ocupado', 'cancelado', 'encerrado'));

      UPDATE public.agendamentos a
      SET status = 'recusado',
          mensagem_admin = COALESCE(
            NULLIF(TRIM(a.mensagem_admin), ''),
            'Solicitação encerrada automaticamente por prazo expirado.'
          ),
          atualizado_em = NOW()
      FROM public.horarios_disponiveis h
      WHERE a.horario_id = h.id
        AND a.status = 'pendente'
        AND h.status = 'pendente'
        AND (
          h.data < (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
          OR (
            h.data = (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
            AND h.hora_inicio <= (NOW() AT TIME ZONE 'America/Sao_Paulo')::time
          )
        );

      UPDATE public.horarios_disponiveis
      SET status = 'encerrado'
      WHERE status IN ('livre', 'pendente')
        AND (
          data < (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
          OR (
            data = (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
            AND hora_inicio <= (NOW() AT TIME ZONE 'America/Sao_Paulo')::time
          )
        );
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE public.horarios_disponiveis
      SET status = 'cancelado'
      WHERE status = 'encerrado';

      ALTER TABLE public.horarios_disponiveis
        DROP CONSTRAINT IF EXISTS horarios_disponiveis_status_check;

      ALTER TABLE public.horarios_disponiveis
        ADD CONSTRAINT horarios_disponiveis_status_check
        CHECK (status IN ('livre', 'pendente', 'ocupado', 'cancelado'));
    `);
  },
};
