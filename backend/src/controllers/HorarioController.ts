import { Request, Response } from 'express';
import { QueryTypes } from 'sequelize';
import { v4 as uuidv4 } from 'uuid';
import { sequelize } from '../models';
import {
  criarDataLocal,
  ehDataPassada,
  ehHorarioEncerrado,
  encerrarHorariosExpirados,
  formatarDataSQL,
  horaParaMinutos,
  minutosParaHora,
  obterAgoraClinica,
  validarServicoOpcional,
} from '../utils/agendaHelpers';

class HorarioController {
  async listar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const ehAdmin =
      req.usuario?.perfil === 'admin' || req.usuario?.tipo === 'admin';

    try {
      await encerrarHorariosExpirados(tenantId);

      if (ehAdmin) {
        const horarios = await sequelize.query(
          `SELECT
            h.id,
            TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
            h.hora_inicio,
            h.hora_fim,
            h.status,
            h.grupo_recorrencia_id,
            a.id AS agendamento_id,
            a.servico_id,
            s.nome AS servico_nome,
            s.valor_centavos AS servico_valor_centavos,
            a.status AS status_agendamento,
            a.confirmacao_status,
            a.presenca_status,
            a.token_confirmacao,
            a.mensagem_admin,
            a.nota_privada,
            a.nota_atualizada_em,
            COALESCE(a.valor_cobrado_centavos, u.valor_sessao_padrao_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos,
            a.pagamento_status,
            a.forma_pagamento,
            a.pago_em,
            a.recorrente,
            u.id AS cliente_id,
            u.nome AS cliente_nome,
            u.telefone AS cliente_telefone,
            prev_nota.nota_privada AS ultima_nota_privada,
            prev_nota.data AS ultima_nota_data,
            prev_nota.hora_inicio AS ultima_nota_hora
          FROM horarios_disponiveis h
          LEFT JOIN agendamentos a ON a.horario_id = h.id AND a.tenant_id = :tenantId AND a.status != 'recusado'
          LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
          LEFT JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
          LEFT JOIN LATERAL (
            SELECT
              a2.nota_privada,
              TO_CHAR(h2.data, 'YYYY-MM-DD') AS data,
              h2.hora_inicio
            FROM agendamentos a2
            JOIN horarios_disponiveis h2 ON h2.id = a2.horario_id AND h2.tenant_id = :tenantId
            WHERE a.cliente_id IS NOT NULL
              AND a2.tenant_id = :tenantId
              AND a2.cliente_id = a.cliente_id
              AND a2.id != a.id
              AND a2.status = 'aprovado'
              AND a2.nota_privada IS NOT NULL
              AND TRIM(a2.nota_privada) != ''
              AND (h2.data < h.data OR (h2.data = h.data AND h2.hora_inicio < h.hora_inicio))
            ORDER BY h2.data DESC, h2.hora_inicio DESC
            LIMIT 1
          ) prev_nota ON TRUE
          WHERE h.tenant_id = :tenantId
            AND h.status != 'cancelado'
          ORDER BY h.data ASC, h.hora_inicio ASC`,
          {
            replacements: { tenantId },
            type: QueryTypes.SELECT,
          }
        );

        return res.status(200).json(horarios);
      }

      const horarios = await sequelize.query(
        `SELECT
          h.id,
          TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
          h.hora_inicio,
          h.hora_fim,
          h.status,
          CASE WHEN a.cliente_id = :usuarioId THEN a.id ELSE NULL END AS agendamento_id,
          CASE WHEN a.cliente_id = :usuarioId THEN a.servico_id ELSE NULL END AS servico_id,
          CASE WHEN a.cliente_id = :usuarioId THEN s.nome ELSE NULL END AS servico_nome,
          CASE WHEN a.cliente_id = :usuarioId THEN s.valor_centavos ELSE NULL END AS servico_valor_centavos,
          CASE WHEN a.cliente_id = :usuarioId THEN a.status ELSE NULL END AS status_agendamento,
          CASE WHEN a.cliente_id = :usuarioId THEN a.confirmacao_status ELSE NULL END AS confirmacao_status,
          CASE WHEN a.cliente_id = :usuarioId THEN a.presenca_status ELSE NULL END AS presenca_status,
          CASE WHEN a.cliente_id = :usuarioId THEN a.mensagem_admin ELSE NULL END AS mensagem_admin,
          CASE WHEN a.cliente_id = :usuarioId THEN a.recorrente ELSE NULL END AS recorrente,
          CASE WHEN a.cliente_id = :usuarioId THEN u.id ELSE NULL END AS cliente_id,
          CASE WHEN a.cliente_id = :usuarioId THEN u.nome ELSE NULL END AS cliente_nome
        FROM horarios_disponiveis h
        LEFT JOIN agendamentos a ON a.horario_id = h.id AND a.tenant_id = :tenantId AND a.status != 'recusado'
        LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
        LEFT JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
        WHERE h.tenant_id = :tenantId
          AND h.status NOT IN ('cancelado', 'encerrado')
        ORDER BY h.data ASC, h.hora_inicio ASC`,
        {
          replacements: { tenantId, usuarioId: req.usuario?.id },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json(horarios);
    } catch (error) {
      console.error('Erro ao buscar horários do calendário:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao buscar horários do calendário.' });
    }
  }

  async criarDisponibilidade(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { data, hora_inicio, hora_fim, duracao_minutos } = req.body || {};

    if (!data || !hora_inicio || !hora_fim || !duracao_minutos) {
      return res.status(400).json({
        message: 'Preencha data, hora_inicio, hora_fim e duracao_minutos.',
      });
    }

    if (ehDataPassada(String(data))) {
      return res.status(400).json({
        message: 'Não é possível liberar horários em datas passadas.',
      });
    }

    const inicioMin = horaParaMinutos(String(hora_inicio));
    const fimMin = horaParaMinutos(String(hora_fim));
    const duracao = Number(duracao_minutos);

    if (duracao <= 0 || inicioMin + duracao > fimMin) {
      return res
        .status(400)
        .json({ message: 'Faixa de horário ou duração inválida.' });
    }

    const blocosGerados: Array<{ inicio: string; fim: string }> = [];
    let ignoradosPassados = 0;
    for (let atual = inicioMin; atual + duracao <= fimMin; atual += duracao) {
      const inicio = minutosParaHora(atual);
      const fim = minutosParaHora(atual + duracao);
      if (ehHorarioEncerrado(String(data), inicio)) {
        ignoradosPassados++;
        continue;
      }
      blocosGerados.push({ inicio, fim });
    }

    if (blocosGerados.length === 0) {
      return res.status(400).json({
        message: 'Não é possível liberar horários que já passaram.',
      });
    }

    const transaction = await sequelize.transaction();
    try {
      const inseridos: unknown[] = [];
      let ignorados = 0;

      for (const bloco of blocosGerados) {
        const conflito = await sequelize.query<{ id: number }>(
          `SELECT id
           FROM horarios_disponiveis
           WHERE tenant_id = :tenantId
             AND data = :data
             AND status NOT IN ('cancelado', 'encerrado')
             AND hora_inicio < :fim::time
             AND hora_fim > :inicio::time
           LIMIT 1`,
          {
            replacements: {
              tenantId,
              data,
              inicio: bloco.inicio,
              fim: bloco.fim,
            },
            type: QueryTypes.SELECT,
            transaction,
          }
        );

        if (conflito.length > 0) {
          ignorados++;
          continue;
        }

        const resInsert = await sequelize.query(
          `INSERT INTO horarios_disponiveis (tenant_id, data, hora_inicio, hora_fim, status)
           VALUES (:tenantId, :data, :inicio, :fim, 'livre')
           ON CONFLICT (tenant_id, data, hora_inicio, hora_fim)
           DO UPDATE SET status = 'livre', grupo_recorrencia_id = NULL
           WHERE horarios_disponiveis.status IN ('cancelado', 'encerrado')
           RETURNING *`,
          {
            replacements: {
              tenantId,
              data,
              inicio: bloco.inicio,
              fim: bloco.fim,
            },
            type: QueryTypes.SELECT,
            transaction,
          }
        );

        if (resInsert[0]) {
          inseridos.push(resInsert[0]);
        } else {
          ignorados++;
        }
      }

      await transaction.commit();

      if (inseridos.length === 0) {
        return res.status(409).json({
          message:
            'Todos os horários dessa faixa já existem ou conflitam com horários cadastrados neste dia.',
        });
      }

      const partesAviso: string[] = [];
      if (ignorados > 0) {
        partesAviso.push(`${ignorados} ignorado(s) por conflito`);
      }
      if (ignoradosPassados > 0) {
        partesAviso.push(`${ignoradosPassados} já encerrado(s) ignorado(s)`);
      }

      const message =
        partesAviso.length > 0
          ? `${inseridos.length} horário(s) liberado(s) (${partesAviso.join(' • ')}).`
          : `${inseridos.length} horário(s) liberado(s) no calendário.`;

      return res.status(201).json({
        message,
        horarios: inseridos,
        ignorados,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao gerar blocos de horários:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao gerar blocos de horários.' });
    }
  }

  async criarDisponibilidadeLote(
    req: Request,
    res: Response
  ): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const {
      data_inicio,
      dias_semana,
      semanas = 4,
      hora_inicio,
      hora_fim,
      duracao_minutos,
    } = req.body || {};

    if (
      !data_inicio ||
      !Array.isArray(dias_semana) ||
      dias_semana.length === 0 ||
      !hora_inicio ||
      !hora_fim ||
      !duracao_minutos
    ) {
      return res.status(400).json({
        message:
          'Preencha data_inicio, dias_semana, hora_inicio, hora_fim e duracao_minutos.',
      });
    }

    if (ehDataPassada(String(data_inicio))) {
      return res.status(400).json({
        message: 'A data inicial da grade não pode estar no passado.',
      });
    }

    const diasValidos = [...new Set(dias_semana.map(Number))].filter(
      (d) => Number.isInteger(d) && d >= 0 && d <= 6
    );
    if (diasValidos.length === 0) {
      return res
        .status(400)
        .json({ message: 'Selecione pelo menos um dia da semana válido.' });
    }

    const qtdSemanas = Number(semanas);
    if (!Number.isInteger(qtdSemanas) || qtdSemanas < 1 || qtdSemanas > 12) {
      return res
        .status(400)
        .json({ message: 'A quantidade de semanas deve estar entre 1 e 12.' });
    }

    const inicioMin = horaParaMinutos(String(hora_inicio));
    const fimMin = horaParaMinutos(String(hora_fim));
    const duracao = Number(duracao_minutos);

    if (duracao <= 0 || inicioMin + duracao > fimMin) {
      return res
        .status(400)
        .json({ message: 'Faixa de horário ou duração inválida.' });
    }

    const blocosGerados: Array<{ inicio: string; fim: string }> = [];
    for (let atual = inicioMin; atual + duracao <= fimMin; atual += duracao) {
      blocosGerados.push({
        inicio: minutosParaHora(atual),
        fim: minutosParaHora(atual + duracao),
      });
    }

    const datasAlvo: string[] = [];
    const cursor = criarDataLocal(String(data_inicio));
    const totalDias = qtdSemanas * 7;

    for (let i = 0; i < totalDias; i++) {
      if (diasValidos.includes(cursor.getDay())) {
        datasAlvo.push(formatarDataSQL(cursor));
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    if (datasAlvo.length === 0) {
      return res
        .status(400)
        .json({ message: 'Nenhuma data corresponde aos dias selecionados.' });
    }

    const transaction = await sequelize.transaction();
    try {
      let inseridos = 0;
      let ignorados = 0;
      const diasComInsercao = new Set<string>();

      for (const data of datasAlvo) {
        for (const bloco of blocosGerados) {
          if (ehHorarioEncerrado(data, bloco.inicio)) {
            continue;
          }

          const conflito = await sequelize.query<{ id: number }>(
            `SELECT id
             FROM horarios_disponiveis
             WHERE tenant_id = :tenantId
               AND data = :data
               AND status NOT IN ('cancelado', 'encerrado')
               AND hora_inicio < :fim::time
               AND hora_fim > :inicio::time
             LIMIT 1`,
            {
              replacements: {
                tenantId,
                data,
                inicio: bloco.inicio,
                fim: bloco.fim,
              },
              type: QueryTypes.SELECT,
              transaction,
            }
          );

          if (conflito.length > 0) {
            ignorados++;
            continue;
          }

          const resInsert = await sequelize.query<{ id: number }>(
            `INSERT INTO horarios_disponiveis (tenant_id, data, hora_inicio, hora_fim, status)
             VALUES (:tenantId, :data, :inicio, :fim, 'livre')
             ON CONFLICT (tenant_id, data, hora_inicio, hora_fim)
             DO UPDATE SET status = 'livre', grupo_recorrencia_id = NULL
             WHERE horarios_disponiveis.status IN ('cancelado', 'encerrado')
             RETURNING id`,
            {
              replacements: {
                tenantId,
                data,
                inicio: bloco.inicio,
                fim: bloco.fim,
              },
              type: QueryTypes.SELECT,
              transaction,
            }
          );

          if (resInsert[0]) {
            inseridos++;
            diasComInsercao.add(data);
          } else {
            ignorados++;
          }
        }
      }

      await transaction.commit();

      if (inseridos === 0) {
        return res.status(409).json({
          message:
            'Todos os horários dessa grade já existem ou conflitam com horários cadastrados.',
        });
      }

      const sufixoConflito =
        ignorados > 0 ? ` ${ignorados} ignorado(s) por conflito.` : '';

      return res.status(201).json({
        message: `${inseridos} horário(s) liberado(s) em ${diasComInsercao.size} dia(s).${sufixoConflito}`,
        inseridos,
        ignorados,
        dias_afetados: diasComInsercao.size,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao gerar grade semanal de horários:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao gerar grade semanal de horários.' });
    }
  }

  async reservar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { horario_id, cliente_id, servico_id, mensagem_admin } =
      req.body || {};

    if (!horario_id || !cliente_id) {
      return res
        .status(400)
        .json({ message: 'Informe horario_id e cliente_id.' });
    }

    await encerrarHorariosExpirados(tenantId);

    const transaction = await sequelize.transaction();
    try {
      const servicoCheck = await validarServicoOpcional(
        servico_id,
        tenantId,
        transaction
      );
      if (!servicoCheck.valido) {
        await transaction.rollback();
        return res.status(400).json({ message: servicoCheck.erro });
      }

      const clientes = await sequelize.query<{
        id: number;
        nome: string;
        valor_sessao_padrao_centavos: number | null;
      }>(
        `SELECT id, nome, valor_sessao_padrao_centavos
         FROM usuarios
         WHERE id = :clienteId
           AND tenant_id = :tenantId
           AND tipo = 'cliente'
           AND ativo = TRUE`,
        {
          replacements: { clienteId: Number(cliente_id), tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const cliente = clientes[0];
      if (!cliente) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      const horarios = await sequelize.query<{
        id: number;
        data: string;
        hora_inicio: string;
        status: string;
      }>(
        `SELECT id, TO_CHAR(data, 'YYYY-MM-DD') AS data, hora_inicio, status
         FROM horarios_disponiveis
         WHERE id = :horarioId
           AND tenant_id = :tenantId
         FOR UPDATE`,
        {
          replacements: { horarioId: Number(horario_id), tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const horario = horarios[0];
      if (!horario) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Horário não encontrado.' });
      }

      if (
        horario.status === 'encerrado' ||
        ehHorarioEncerrado(horario.data, horario.hora_inicio)
      ) {
        await transaction.rollback();
        return res.status(409).json({
          message:
            'Este horário já foi encerrado e não aceita novos agendamentos.',
        });
      }

      if (horario.status !== 'livre') {
        await transaction.rollback();
        return res.status(409).json({
          message: 'Este horário não está disponível para reserva.',
        });
      }

      await sequelize.query(
        `UPDATE horarios_disponiveis
         SET status = 'ocupado'
         WHERE id = :horarioId
           AND tenant_id = :tenantId`,
        {
          replacements: { horarioId: Number(horario_id), tenantId },
          transaction,
        }
      );

      const observacao =
        mensagem_admin && String(mensagem_admin).trim()
          ? String(mensagem_admin).trim()
          : null;

      const valorInicial =
        cliente.valor_sessao_padrao_centavos !== null &&
        cliente.valor_sessao_padrao_centavos !== undefined
          ? cliente.valor_sessao_padrao_centavos
          : servicoCheck.valor_centavos;

      const agendamentoRes = await sequelize.query(
        `INSERT INTO agendamentos (tenant_id, horario_id, cliente_id, servico_id, valor_cobrado_centavos, status, mensagem_admin, recorrente)
         VALUES (:tenantId, :horarioId, :clienteId, :servicoId, :valor, 'aprovado', :observacao, FALSE)
         RETURNING *`,
        {
          replacements: {
            tenantId,
            horarioId: Number(horario_id),
            clienteId: Number(cliente_id),
            servicoId: servicoCheck.id,
            valor: valorInicial,
            observacao,
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      await transaction.commit();
      return res.status(201).json({
        message: `Horário reservado para ${cliente.nome}.`,
        agendamento: agendamentoRes[0],
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao reservar horário:', error);
      return res.status(500).json({ message: 'Erro ao reservar horário.' });
    }
  }

  async criarRecorrencia(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const {
      cliente_id,
      servico_id,
      data_inicio,
      hora_inicio,
      hora_fim,
      mensagem_admin,
      intervalo_dias = 7,
      quantidade_sessoes = null,
    } = req.body || {};

    if (!cliente_id || !data_inicio || !hora_inicio || !hora_fim) {
      return res.status(400).json({
        message: 'Informe cliente_id, data_inicio, hora_inicio e hora_fim.',
      });
    }

    const intervalo = Number(intervalo_dias);
    if (![7, 14].includes(intervalo)) {
      return res.status(400).json({
        message: 'O intervalo deve ser 7 (semanal) ou 14 (quinzenal) dias.',
      });
    }

    if (horaParaMinutos(String(hora_fim)) <= horaParaMinutos(String(hora_inicio))) {
      return res
        .status(400)
        .json({ message: 'O horário final deve ser maior que o inicial.' });
    }

    if (
      ehDataPassada(String(data_inicio)) ||
      ehHorarioEncerrado(String(data_inicio), String(hora_inicio))
    ) {
      return res.status(400).json({
        message:
          'A primeira sessão da recorrência não pode estar em uma data ou horário já encerrado.',
      });
    }

    const qtdSolicitada = quantidade_sessoes ? Number(quantidade_sessoes) : null;
    if (
      qtdSolicitada !== null &&
      (!Number.isInteger(qtdSolicitada) ||
        qtdSolicitada < 1 ||
        qtdSolicitada > 60)
    ) {
      return res
        .status(400)
        .json({ message: 'A quantidade de sessões deve estar entre 1 e 60.' });
    }

    const dataAtual = criarDataLocal(String(data_inicio));
    const anoAlvo = dataAtual.getFullYear();
    const ultimoDiaDoAno = new Date(anoAlvo, 11, 31);
    const datasAlvo: string[] = [];

    if (qtdSolicitada !== null) {
      for (let i = 0; i < qtdSolicitada; i++) {
        datasAlvo.push(formatarDataSQL(dataAtual));
        dataAtual.setDate(dataAtual.getDate() + intervalo);
      }
    } else {
      while (dataAtual <= ultimoDiaDoAno) {
        datasAlvo.push(formatarDataSQL(dataAtual));
        dataAtual.setDate(dataAtual.getDate() + intervalo);
      }
    }

    const grupoRecorrenciaId = uuidv4();
    const tipoLabel = intervalo === 14 ? 'quinzenal' : 'semanal';
    const obsPadrao =
      intervalo === 14
        ? 'Horário quinzenal reservado pelo administrador.'
        : 'Horário semanal fixo reservado pelo administrador.';
    const observacao =
      mensagem_admin && String(mensagem_admin).trim()
        ? String(mensagem_admin).trim()
        : obsPadrao;

    const transaction = await sequelize.transaction();
    try {
      const servicoCheck = await validarServicoOpcional(
        servico_id,
        tenantId,
        transaction
      );
      if (!servicoCheck.valido) {
        await transaction.rollback();
        return res.status(400).json({ message: servicoCheck.erro });
      }

      const clientes = await sequelize.query<{
        id: number;
        nome: string;
        valor_sessao_padrao_centavos: number | null;
      }>(
        `SELECT id, nome, valor_sessao_padrao_centavos
         FROM usuarios
         WHERE id = :clienteId
           AND tenant_id = :tenantId
           AND tipo = 'cliente'
           AND ativo = TRUE`,
        {
          replacements: { clienteId: Number(cliente_id), tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      if (!clientes[0]) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      const valorRecorrencia =
        clientes[0].valor_sessao_padrao_centavos !== null &&
        clientes[0].valor_sessao_padrao_centavos !== undefined
          ? clientes[0].valor_sessao_padrao_centavos
          : servicoCheck.valor_centavos;

      let sessoesCriadas = 0;
      const datasConflito: string[] = [];

      for (const dataFormatada of datasAlvo) {
        const conflito = await sequelize.query<{
          id: number;
          status: string;
          hora_inicio: string;
          hora_fim: string;
        }>(
          `SELECT id, status, hora_inicio, hora_fim
           FROM horarios_disponiveis
           WHERE tenant_id = :tenantId
             AND data = :data
             AND status NOT IN ('cancelado', 'encerrado')
             AND hora_inicio < :fim::time
             AND hora_fim > :inicio::time`,
          {
            replacements: {
              tenantId,
              data: dataFormatada,
              inicio: hora_inicio,
              fim: hora_fim,
            },
            type: QueryTypes.SELECT,
            transaction,
          }
        );

        const temConflitoReal = conflito.some((row) => {
          const ehMesmoBlocoLivre =
            row.status === 'livre' &&
            row.hora_inicio.slice(0, 5) === String(hora_inicio).slice(0, 5) &&
            row.hora_fim.slice(0, 5) === String(hora_fim).slice(0, 5);
          return !ehMesmoBlocoLivre;
        });

        if (temConflitoReal) {
          datasConflito.push(dataFormatada);
          continue;
        }

        const resHorario = await sequelize.query<{ id: number }>(
          `INSERT INTO horarios_disponiveis (tenant_id, data, hora_inicio, hora_fim, status, grupo_recorrencia_id)
           VALUES (:tenantId, :data, :inicio, :fim, 'ocupado', :grupoId)
           ON CONFLICT (tenant_id, data, hora_inicio, hora_fim)
           DO UPDATE SET status = 'ocupado', grupo_recorrencia_id = :grupoId
           WHERE horarios_disponiveis.status IN ('livre', 'cancelado', 'encerrado')
           RETURNING id`,
          {
            replacements: {
              tenantId,
              data: dataFormatada,
              inicio: hora_inicio,
              fim: hora_fim,
              grupoId: grupoRecorrenciaId,
            },
            type: QueryTypes.SELECT,
            transaction,
          }
        );

        if (!resHorario[0]) {
          datasConflito.push(dataFormatada);
          continue;
        }

        await sequelize.query(
          `INSERT INTO agendamentos (tenant_id, horario_id, cliente_id, servico_id, valor_cobrado_centavos, status, mensagem_admin, recorrente)
           VALUES (:tenantId, :horarioId, :clienteId, :servicoId, :valor, 'aprovado', :observacao, TRUE)`,
          {
            replacements: {
              tenantId,
              horarioId: resHorario[0].id,
              clienteId: Number(cliente_id),
              servicoId: servicoCheck.id,
              valor: valorRecorrencia,
              observacao,
            },
            transaction,
          }
        );

        sessoesCriadas++;
      }

      if (sessoesCriadas === 0) {
        await transaction.rollback();
        return res.status(409).json({
          message:
            'Nenhuma sessão pôde ser criada porque todas as datas conflitam com horários já cadastrados ou ocupados.',
          datas_conflito: datasConflito,
        });
      }

      await transaction.commit();

      const sufixoConflito =
        datasConflito.length > 0
          ? ` ${datasConflito.length} data(s) ignorada(s) por conflito.`
          : '';

      return res.status(201).json({
        message: `Reserva ${tipoLabel} criada com sucesso (${sessoesCriadas} sessão(ões)).${sufixoConflito}`,
        grupo_recorrencia_id: grupoRecorrenciaId,
        sessoes_criadas: sessoesCriadas,
        datas_conflito: datasConflito,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao criar reserva recorrente:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao criar reserva recorrente.' });
    }
  }

  async encerrarRecorrencia(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { grupoId } = req.params;
    const { a_partir_de, liberar_vagas = true, mensagem_admin } =
      req.body || {};

    if (!a_partir_de) {
      return res.status(400).json({
        message:
          'Informe a data inicial (a_partir_de) para encerrar a recorrência.',
      });
    }

    const transaction = await sequelize.transaction();
    try {
      const resHorarios = await sequelize.query<{ id: number }>(
        `SELECT id
         FROM horarios_disponiveis
         WHERE tenant_id = :tenantId
           AND grupo_recorrencia_id = :grupoId
           AND data >= :aPartirDe::date
           AND status != 'cancelado'
         FOR UPDATE`,
        {
          replacements: { tenantId, grupoId, aPartirDe: a_partir_de },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const ids = resHorarios.map((r) => r.id);
      if (ids.length === 0) {
        await transaction.rollback();
        return res.status(404).json({
          message:
            'Nenhuma ocorrência ativa encontrada para esta recorrência a partir desta data.',
        });
      }

      const observacao =
        mensagem_admin && String(mensagem_admin).trim()
          ? String(mensagem_admin).trim()
          : null;

      await sequelize.query(
        `UPDATE agendamentos
         SET status = 'recusado',
             mensagem_admin = COALESCE(:observacao, 'Série recorrente encerrada pelo administrador.'),
             atualizado_em = NOW()
         WHERE tenant_id = :tenantId
           AND horario_id IN (:ids)
           AND status != 'recusado'`,
        {
          replacements: { tenantId, observacao, ids },
          transaction,
        }
      );

      if (liberar_vagas) {
        const agora = obterAgoraClinica();
        await sequelize.query(
          `UPDATE horarios_disponiveis
           SET status = CASE
                 WHEN data < :hoje::date
                   OR (data = :hoje::date AND hora_inicio <= :horaAtual::time)
                 THEN 'encerrado'
                 ELSE 'livre'
               END,
               grupo_recorrencia_id = NULL
           WHERE tenant_id = :tenantId
             AND id IN (:ids)`,
          {
            replacements: {
              tenantId,
              ids,
              hoje: agora.dataSQL,
              horaAtual: agora.horaSQL,
            },
            transaction,
          }
        );
      } else {
        await sequelize.query(
          `UPDATE horarios_disponiveis
           SET status = 'cancelado'
           WHERE tenant_id = :tenantId
             AND id IN (:ids)`,
          {
            replacements: { tenantId, ids },
            transaction,
          }
        );
      }

      await transaction.commit();
      return res.status(200).json({
        message: liberar_vagas
          ? `${ids.length} sessão(ões) da recorrência encerrada(s) e vaga(s) liberada(s).`
          : `${ids.length} sessão(ões) da recorrência removida(s) da agenda.`,
        afetados: ids.length,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao encerrar série recorrente:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao encerrar série recorrente.' });
    }
  }

  async desmarcar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { mensagem_admin } = req.body || {};

    const transaction = await sequelize.transaction();
    try {
      const resHorario = await sequelize.query<{
        id: number;
        data: string;
        hora_inicio: string;
        status: string;
      }>(
        `SELECT id, TO_CHAR(data, 'YYYY-MM-DD') AS data, hora_inicio, status
         FROM horarios_disponiveis
         WHERE id = :id
           AND tenant_id = :tenantId
         FOR UPDATE`,
        {
          replacements: { id: Number(id), tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const horario = resHorario[0];
      if (!horario) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Horário não encontrado.' });
      }

      if (horario.status === 'livre') {
        await transaction.rollback();
        return res.status(409).json({ message: 'Este horário já está livre.' });
      }

      if (horario.status === 'cancelado' || horario.status === 'encerrado') {
        await transaction.rollback();
        return res.status(409).json({
          message: 'Este horário já está cancelado ou encerrado.',
        });
      }

      const observacao =
        mensagem_admin && String(mensagem_admin).trim()
          ? String(mensagem_admin).trim()
          : null;

      await sequelize.query(
        `UPDATE agendamentos
         SET status = 'recusado',
             mensagem_admin = COALESCE(:observacao, 'Consulta desmarcada pelo administrador.'),
             atualizado_em = NOW()
         WHERE tenant_id = :tenantId
           AND horario_id = :id
           AND status != 'recusado'`,
        {
          replacements: { tenantId, observacao, id: Number(id) },
          transaction,
        }
      );

      const jaEncerrado = ehHorarioEncerrado(horario.data, horario.hora_inicio);
      const novoStatus = jaEncerrado ? 'encerrado' : 'livre';

      await sequelize.query(
        `UPDATE horarios_disponiveis
         SET status = :novoStatus, grupo_recorrencia_id = NULL
         WHERE id = :id
           AND tenant_id = :tenantId`,
        {
          replacements: { id: Number(id), tenantId, novoStatus },
          transaction,
        }
      );

      await transaction.commit();
      return res.status(200).json({
        message: jaEncerrado
          ? 'Consulta desmarcada. Como o horário já passou, a vaga foi encerrada.'
          : 'Consulta desmarcada e vaga liberada para novo agendamento.',
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao desmarcar consulta:', error);
      return res.status(500).json({ message: 'Erro ao desmarcar consulta.' });
    }
  }

  async atualizarOuCancelar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { nova_data, nova_hora_inicio, nova_hora_fim, cancelar, mensagem_admin } =
      req.body || {};

    const transaction = await sequelize.transaction();
    try {
      const resAtual = await sequelize.query<{
        id: number;
        data: string;
        hora_inicio: string;
        hora_fim: string;
        status: string;
      }>(
        `SELECT id, TO_CHAR(data, 'YYYY-MM-DD') AS data, hora_inicio, hora_fim, status
         FROM horarios_disponiveis
         WHERE id = :id
           AND tenant_id = :tenantId
         FOR UPDATE`,
        {
          replacements: { id: Number(id), tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const horarioAtual = resAtual[0];
      if (!horarioAtual) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Horário não encontrado.' });
      }

      if (cancelar) {
        await sequelize.query(
          `UPDATE horarios_disponiveis
           SET status = 'cancelado'
           WHERE id = :id
             AND tenant_id = :tenantId`,
          { replacements: { id: Number(id), tenantId }, transaction }
        );
        await sequelize.query(
          `UPDATE agendamentos
           SET status = 'recusado',
               mensagem_admin = COALESCE(:mensagem, 'Horário cancelado pelo administrador.'),
               atualizado_em = NOW()
           WHERE horario_id = :id
             AND tenant_id = :tenantId`,
          {
            replacements: {
              mensagem: mensagem_admin || null,
              id: Number(id),
              tenantId,
            },
            transaction,
          }
        );
      } else {
        if (
          horarioAtual.status === 'encerrado' ||
          horarioAtual.status === 'cancelado'
        ) {
          await transaction.rollback();
          return res.status(409).json({
            message: 'Horários encerrados ou cancelados não podem ser editados.',
          });
        }

        const dataFinal = String(nova_data || horarioAtual.data);
        const inicioFinal = String(nova_hora_inicio || horarioAtual.hora_inicio);
        const fimFinal = String(nova_hora_fim || horarioAtual.hora_fim);

        if (horaParaMinutos(fimFinal) <= horaParaMinutos(inicioFinal)) {
          await transaction.rollback();
          return res.status(400).json({
            message: 'O horário final deve ser maior que o inicial.',
          });
        }

        if (ehHorarioEncerrado(dataFinal, inicioFinal)) {
          await transaction.rollback();
          return res.status(400).json({
            message:
              'Não é possível reagendar para uma data ou horário já encerrado.',
          });
        }

        await sequelize.query(
          `UPDATE horarios_disponiveis
           SET data = :novaData,
               hora_inicio = :novaInicio,
               hora_fim = :novaFim
           WHERE id = :id
             AND tenant_id = :tenantId`,
          {
            replacements: {
              novaData: dataFinal,
              novaInicio: inicioFinal,
              novaFim: fimFinal,
              id: Number(id),
              tenantId,
            },
            transaction,
          }
        );

        if (mensagem_admin) {
          await sequelize.query(
            `UPDATE agendamentos
             SET mensagem_admin = :mensagem, atualizado_em = NOW()
             WHERE horario_id = :id
               AND tenant_id = :tenantId`,
            {
              replacements: {
                mensagem: mensagem_admin,
                id: Number(id),
                tenantId,
              },
              transaction,
            }
          );
        }
      }

      await transaction.commit();
      return res
        .status(200)
        .json({ message: 'Horário atualizado com sucesso.' });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao alterar ocorrência do horário:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao alterar ocorrência do horário.' });
    }
  }
}

export default new HorarioController();