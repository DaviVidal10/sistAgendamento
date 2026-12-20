import { Request, Response } from 'express';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../models';
import {
  ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS,
  dentroDaAntecedenciaMinima,
  ehHorarioEncerrado,
  encerrarHorariosExpirados,
  formatarAntecedenciaPTBR,
  obterConfiguracoesClinica,
  UUID_REGEX,
  validarServicoOpcional,
} from '../utils/agendaHelpers';

class AgendamentoController {
  async solicitar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { horario_id, servico_id } = req.body || {};
    const clienteId = req.usuario?.id;

    if (!horario_id) {
      return res
        .status(400)
        .json({ message: 'Informe o horário desejado.' });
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
          message: 'Este horário já foi solicitado ou ocupado.',
        });
      }

      const configClinica = await obterConfiguracoesClinica(
        tenantId,
        transaction
      );
      const antecedenciaMinima =
        configClinica.antecedencia_minima_minutos ??
        ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS;

      if (
        antecedenciaMinima > 0 &&
        dentroDaAntecedenciaMinima(
          horario.data,
          horario.hora_inicio,
          antecedenciaMinima
        )
      ) {
        await transaction.rollback();
        return res.status(400).json({
          message: `Solicitações pelo paciente exigem pelo menos ${formatarAntecedenciaPTBR(antecedenciaMinima)} de antecedência.`,
        });
      }

      await sequelize.query(
        `UPDATE horarios_disponiveis
         SET status = 'pendente'
         WHERE id = :horarioId
           AND tenant_id = :tenantId`,
        {
          replacements: { horarioId: Number(horario_id), tenantId },
          transaction,
        }
      );

      const clienteRows = await sequelize.query<{
        valor_sessao_padrao_centavos: number | null;
      }>(
        `SELECT valor_sessao_padrao_centavos
         FROM usuarios
         WHERE id = :clienteId
           AND tenant_id = :tenantId`,
        {
          replacements: { clienteId, tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const valorPadraoCliente =
        clienteRows[0]?.valor_sessao_padrao_centavos ?? null;
      const valorInicial =
        valorPadraoCliente !== null
          ? valorPadraoCliente
          : servicoCheck.valor_centavos;

      const agendamentoRes = await sequelize.query(
        `INSERT INTO agendamentos (tenant_id, horario_id, cliente_id, servico_id, valor_cobrado_centavos, status)
         VALUES (:tenantId, :horarioId, :clienteId, :servicoId, :valor, 'pendente')
         RETURNING *`,
        {
          replacements: {
            tenantId,
            horarioId: Number(horario_id),
            clienteId,
            servicoId: servicoCheck.id,
            valor: valorInicial,
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      await transaction.commit();
      return res.status(201).json({
        message: 'Solicitação enviada com sucesso.',
        agendamento: agendamentoRes[0],
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao solicitar agendamento:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao solicitar agendamento.' });
    }
  }

  async meusAgendamentos(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;

    try {
      await encerrarHorariosExpirados(tenantId);

      const agendamentos = await sequelize.query(
        `SELECT
          a.id,
          a.horario_id,
          a.servico_id,
          s.nome AS servico_nome,
          s.valor_centavos AS servico_valor_centavos,
          COALESCE(a.valor_cobrado_centavos, u.valor_sessao_padrao_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos,
          a.pagamento_status,
          a.forma_pagamento,
          a.pago_em,
          a.status,
          a.confirmacao_status,
          a.presenca_status,
          a.token_confirmacao,
          a.mensagem_admin,
          a.recorrente,
          TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
          h.hora_inicio,
          h.hora_fim,
          h.status AS status_horario
        FROM agendamentos a
        JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
        JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
        LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
        WHERE a.tenant_id = :tenantId
          AND a.cliente_id = :clienteId
        ORDER BY h.data ASC, h.hora_inicio ASC`,
        {
          replacements: { tenantId, clienteId: req.usuario?.id },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json(agendamentos);
    } catch (error) {
      console.error('Erro ao buscar agendamentos do cliente:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao buscar seus agendamentos.' });
    }
  }

  async consultarConfirmacaoPublica(
    req: Request,
    res: Response
  ): Promise<Response> {
    const token = String(req.params.token || '');

    if (!UUID_REGEX.test(token)) {
      return res
        .status(404)
        .json({ message: 'Link de confirmação inválido ou expirado.' });
    }

    try {
      const resultado = await sequelize.query(
        `SELECT
          a.id,
          a.servico_id,
          s.nome AS servico_nome,
          s.valor_centavos AS servico_valor_centavos,
          a.status AS status_agendamento,
          a.confirmacao_status,
          a.presenca_status,
          a.mensagem_admin,
          a.recorrente,
          TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
          h.hora_inicio,
          h.hora_fim,
          h.status AS status_horario,
          u.nome AS paciente_nome,
          t.nome AS espaco_nome
        FROM agendamentos a
        JOIN horarios_disponiveis h ON h.id = a.horario_id
        JOIN usuarios u ON u.id = a.cliente_id
        JOIN tenants t ON t.id = a.tenant_id
        LEFT JOIN servicos s ON s.id = a.servico_id
        WHERE a.token_confirmacao = :token`,
        {
          replacements: { token },
          type: QueryTypes.SELECT,
        }
      );

      if (!resultado[0]) {
        return res
          .status(404)
          .json({ message: 'Link de confirmação inválido ou expirado.' });
      }

      return res.status(200).json(resultado[0]);
    } catch (error) {
      console.error('Erro ao consultar dados da sessão:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao consultar dados da sessão.' });
    }
  }

  async responderConfirmacaoPublica(
    req: Request,
    res: Response
  ): Promise<Response> {
    const token = String(req.params.token || '');
    const { acao } = req.body || {};

    if (!UUID_REGEX.test(token)) {
      return res
        .status(404)
        .json({ message: 'Link de confirmação inválido ou expirado.' });
    }

    if (!['confirmado', 'remarcar'].includes(acao)) {
      return res
        .status(400)
        .json({ message: "A ação deve ser 'confirmado' ou 'remarcar'." });
    }

    try {
      const busca = await sequelize.query<{
        id: number;
        status: string;
        status_horario: string;
      }>(
        `SELECT a.id, a.status, h.status AS status_horario
         FROM agendamentos a
         JOIN horarios_disponiveis h ON h.id = a.horario_id
         WHERE a.token_confirmacao = :token`,
        {
          replacements: { token },
          type: QueryTypes.SELECT,
        }
      );

      const agendamento = busca[0];
      if (!agendamento) {
        return res
          .status(404)
          .json({ message: 'Link de confirmação inválido ou expirado.' });
      }

      if (
        agendamento.status !== 'aprovado' ||
        agendamento.status_horario !== 'ocupado'
      ) {
        return res
          .status(409)
          .json({ message: 'Este agendamento não está mais ativo.' });
      }

      const atualizado = await sequelize.query(
        `UPDATE agendamentos
         SET confirmacao_status = :acao, atualizado_em = NOW()
         WHERE id = :id
         RETURNING id, status, confirmacao_status, atualizado_em`,
        {
          replacements: { acao, id: agendamento.id },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json({
        message:
          acao === 'confirmado'
            ? 'Presença confirmada! Obrigado por avisar.'
            : 'Solicitação de remarcação registrada! O profissional foi avisado.',
        agendamento: atualizado[0],
      });
    } catch (error) {
      console.error('Erro ao registrar confirmação:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao registrar confirmação.' });
    }
  }

  async atualizarConfirmacao(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { confirmacao_status } = req.body || {};
    const ehAdmin =
      req.usuario?.perfil === 'admin' || req.usuario?.tipo === 'admin';

    const permitidos = ehAdmin
      ? ['aguardando', 'confirmado', 'remarcar']
      : ['confirmado', 'remarcar'];

    if (!permitidos.includes(confirmacao_status)) {
      return res
        .status(400)
        .json({ message: 'Status de confirmação inválido.' });
    }

    try {
      const busca = await sequelize.query<{
        id: number;
        cliente_id: number;
        status: string;
        status_horario: string;
      }>(
        `SELECT a.id, a.cliente_id, a.status, h.status AS status_horario
         FROM agendamentos a
         JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
         WHERE a.id = :id
           AND a.tenant_id = :tenantId`,
        {
          replacements: { id: Number(id), tenantId },
          type: QueryTypes.SELECT,
        }
      );

      const agendamento = busca[0];
      if (!agendamento) {
        return res.status(404).json({ message: 'Agendamento não encontrado.' });
      }

      if (!ehAdmin && agendamento.cliente_id !== req.usuario?.id) {
        return res.status(403).json({
          message: 'Você não tem permissão para alterar este agendamento.',
        });
      }

      if (
        agendamento.status !== 'aprovado' ||
        agendamento.status_horario !== 'ocupado'
      ) {
        return res.status(409).json({
          message:
            'Apenas consultas aprovadas podem ter a confirmação alterada.',
        });
      }

      const atualizado = await sequelize.query(
        `UPDATE agendamentos
         SET confirmacao_status = :status, atualizado_em = NOW()
         WHERE id = :id
           AND tenant_id = :tenantId
         RETURNING id, status, confirmacao_status, atualizado_em`,
        {
          replacements: {
            status: confirmacao_status,
            id: Number(id),
            tenantId,
          },
          type: QueryTypes.SELECT,
        }
      );

      const textos: Record<string, string> = {
        confirmado: 'Presença marcada como confirmada.',
        remarcar: 'Solicitação de remarcação registrada.',
        aguardando: 'Status voltou para aguardando confirmação.',
      };

      return res.status(200).json({
        message: textos[confirmacao_status],
        agendamento: atualizado[0],
      });
    } catch (error) {
      console.error('Erro ao atualizar confirmação da consulta:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao atualizar confirmação da consulta.' });
    }
  }

  async atualizarPresenca(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { presenca_status } = req.body || {};

    if (!['pendente', 'concluida', 'falta'].includes(presenca_status)) {
      return res.status(400).json({
        message:
          "O status de presença deve ser 'pendente', 'concluida' ou 'falta'.",
      });
    }

    try {
      const busca = await sequelize.query<{ id: number; status: string }>(
        `SELECT id, status
         FROM agendamentos
         WHERE id = :id
           AND tenant_id = :tenantId`,
        {
          replacements: { id: Number(id), tenantId },
          type: QueryTypes.SELECT,
        }
      );

      const agendamento = busca[0];
      if (!agendamento) {
        return res.status(404).json({ message: 'Agendamento não encontrado.' });
      }

      if (agendamento.status !== 'aprovado') {
        return res.status(409).json({
          message:
            'Apenas consultas aprovadas podem ter comparecimento registrado.',
        });
      }

      const atualizado = await sequelize.query(
        `UPDATE agendamentos
         SET presenca_status = :status, atualizado_em = NOW()
         WHERE id = :id
           AND tenant_id = :tenantId
         RETURNING id, status, confirmacao_status, presenca_status, atualizado_em`,
        {
          replacements: { status: presenca_status, id: Number(id), tenantId },
          type: QueryTypes.SELECT,
        }
      );

      const textos: Record<string, string> = {
        concluida: 'Consulta marcada como concluída.',
        falta: 'Falta registrada no histórico do paciente.',
        pendente: 'Registro de comparecimento redefinido.',
      };

      return res.status(200).json({
        message: textos[presenca_status],
        agendamento: atualizado[0],
      });
    } catch (error) {
      console.error('Erro ao registrar comparecimento:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao registrar comparecimento.' });
    }
  }

  async salvarNota(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { nota_privada } = req.body || {};

    if (
      nota_privada !== undefined &&
      nota_privada !== null &&
      typeof nota_privada !== 'string'
    ) {
      return res
        .status(400)
        .json({ message: 'Formato inválido para a anotação.' });
    }

    const textoLimpo =
      typeof nota_privada === 'string' && nota_privada.trim()
        ? nota_privada.trim()
        : null;

    if (textoLimpo && textoLimpo.length > 5000) {
      return res.status(400).json({
        message: 'A anotação pode ter no máximo 5.000 caracteres.',
      });
    }

    try {
      const atualizado = await sequelize.query(
        `UPDATE agendamentos
         SET nota_privada = :texto,
             nota_atualizada_em = CASE WHEN :texto::text IS NULL THEN NULL ELSE NOW() END,
             atualizado_em = NOW()
         WHERE id = :id
           AND tenant_id = :tenantId
         RETURNING id, nota_privada, nota_atualizada_em, atualizado_em`,
        {
          replacements: { texto: textoLimpo, id: Number(id), tenantId },
          type: QueryTypes.SELECT,
        }
      );

      if (!atualizado[0]) {
        return res.status(404).json({ message: 'Agendamento não encontrado.' });
      }

      return res.status(200).json({
        message: textoLimpo
          ? 'Anotação privada salva com sucesso.'
          : 'Anotação privada removida.',
        agendamento: atualizado[0],
      });
    } catch (error) {
      console.error('Erro ao salvar anotação da sessão:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao salvar anotação da sessão.' });
    }
  }

  async responderSolicitacao(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { decisao, mensagem_admin } = req.body || {};

    if (!['aprovado', 'recusado'].includes(decisao)) {
      return res.status(400).json({
        message: "A decisão deve ser 'aprovado' ou 'recusado'.",
      });
    }

    const transaction = await sequelize.transaction();
    try {
      const busca = await sequelize.query<{
        id: number;
        horario_id: number;
        data: string;
        hora_inicio: string;
        status_horario: string;
      }>(
        `SELECT
           a.id,
           a.horario_id,
           TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
           h.hora_inicio,
           h.status AS status_horario
         FROM agendamentos a
         JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
         WHERE a.id = :id
           AND a.tenant_id = :tenantId
         FOR UPDATE`,
        {
          replacements: { id: Number(id), tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const registro = busca[0];
      if (!registro) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Agendamento não encontrado.' });
      }

      const jaEncerrado =
        registro.status_horario === 'encerrado' ||
        ehHorarioEncerrado(registro.data, registro.hora_inicio);

      if (decisao === 'aprovado' && jaEncerrado) {
        await sequelize.query(
          `UPDATE agendamentos
           SET status = 'recusado',
               mensagem_admin = COALESCE(
                 NULLIF(TRIM(mensagem_admin), ''),
                 'Solicitação encerrada automaticamente por prazo expirado.'
               ),
               atualizado_em = NOW()
           WHERE id = :id
             AND tenant_id = :tenantId`,
          { replacements: { id: Number(id), tenantId }, transaction }
        );
        await sequelize.query(
          `UPDATE horarios_disponiveis
           SET status = 'encerrado'
           WHERE id = :horarioId
             AND tenant_id = :tenantId`,
          {
            replacements: { horarioId: registro.horario_id, tenantId },
            transaction,
          }
        );
        await transaction.commit();
        return res.status(409).json({
          message:
            'Este horário já passou e foi encerrado automaticamente. Não é possível aprovar a solicitação.',
        });
      }

      const mensagemLimpa =
        mensagem_admin && String(mensagem_admin).trim()
          ? String(mensagem_admin).trim()
          : null;

      const mensagemFinal =
        decisao === 'recusado'
          ? mensagemLimpa || 'Solicitação recusada pelo profissional.'
          : mensagemLimpa;

      const resAg = await sequelize.query<{ id: number; horario_id: number }>(
        `UPDATE agendamentos
         SET status = :decisao, mensagem_admin = :mensagem, atualizado_em = NOW()
         WHERE id = :id
           AND tenant_id = :tenantId
         RETURNING *`,
        {
          replacements: {
            decisao,
            mensagem: mensagemFinal,
            id: Number(id),
            tenantId,
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const agendamento = resAg[0];
      const novoStatusHorario =
        decisao === 'aprovado'
          ? 'ocupado'
          : jaEncerrado
            ? 'encerrado'
            : 'livre';
      await sequelize.query(
        `UPDATE horarios_disponiveis
         SET status = :status
         WHERE id = :horarioId
           AND tenant_id = :tenantId`,
        {
          replacements: {
            status: novoStatusHorario,
            horarioId: agendamento.horario_id,
            tenantId,
          },
          transaction,
        }
      );

      await transaction.commit();
      return res.status(200).json({
        message: `Solicitação marcada como ${decisao}.`,
        agendamento,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao responder solicitação:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao responder solicitação.' });
    }
  }

  async atualizarMotivoRecusa(
    req: Request,
    res: Response
  ): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const agendamentoId = Number(req.params.id);
    const { mensagem_admin } = req.body || {};

    if (!Number.isInteger(agendamentoId) || agendamentoId <= 0) {
      return res.status(400).json({ message: 'ID de agendamento inválido.' });
    }

    const textoLimpo =
      typeof mensagem_admin === 'string' ? mensagem_admin.trim() : '';

    if (!textoLimpo) {
      return res
        .status(400)
        .json({ message: 'Informe o motivo da recusa.' });
    }

    if (textoLimpo.length > 500) {
      return res.status(400).json({
        message: 'O motivo da recusa pode ter no máximo 500 caracteres.',
      });
    }

    try {
      const busca = await sequelize.query<{ id: number; status: string }>(
        `SELECT id, status
         FROM agendamentos
         WHERE id = :id
           AND tenant_id = :tenantId`,
        {
          replacements: { id: agendamentoId, tenantId },
          type: QueryTypes.SELECT,
        }
      );

      if (!busca[0]) {
        return res
          .status(404)
          .json({ message: 'Agendamento não encontrado.' });
      }

      if (busca[0].status !== 'recusado') {
        return res.status(409).json({
          message:
            'Apenas agendamentos recusados permitem editar o motivo da recusa.',
        });
      }

      const atualizado = await sequelize.query<{
        id: number;
        status: string;
        mensagem_admin: string;
        atualizado_em: string;
      }>(
        `UPDATE agendamentos
         SET mensagem_admin = :mensagem,
             atualizado_em = NOW()
         WHERE id = :id
           AND tenant_id = :tenantId
         RETURNING id, status, mensagem_admin, atualizado_em`,
        {
          replacements: {
            mensagem: textoLimpo,
            id: agendamentoId,
            tenantId,
          },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json({
        message: 'Motivo da recusa atualizado com sucesso.',
        agendamento: atualizado[0],
      });
    } catch (error) {
      console.error('Erro ao atualizar motivo da recusa:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao atualizar motivo da recusa.' });
    }
  }

  async remarcarSessao(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const agendamentoId = Number(req.params.id);
    const novoHorarioId = Number(req.body?.novo_horario_id);

    if (!Number.isInteger(agendamentoId) || agendamentoId <= 0) {
      return res.status(400).json({ message: 'ID de agendamento inválido.' });
    }

    if (!Number.isInteger(novoHorarioId) || novoHorarioId <= 0) {
      return res
        .status(400)
        .json({ message: 'Selecione uma nova vaga disponível válida.' });
    }

    const transaction = await sequelize.transaction();
    try {
      const atualRows = await sequelize.query<{
        id: number;
        horario_id: number;
        status: string;
        presenca_status: string;
        data_atual: string;
        hora_inicio_atual: string;
      }>(
        `SELECT
          a.id,
          a.horario_id,
          a.status,
          a.presenca_status,
          TO_CHAR(h.data, 'YYYY-MM-DD') AS data_atual,
          h.hora_inicio AS hora_inicio_atual
         FROM agendamentos a
         JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
         WHERE a.id = :agendamentoId
           AND a.tenant_id = :tenantId
         FOR UPDATE OF a, h`,
        {
          replacements: { agendamentoId, tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const atual = atualRows[0];
      if (!atual) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Agendamento não encontrado.' });
      }

      if (atual.status !== 'aprovado') {
        await transaction.rollback();
        return res.status(409).json({
          message: 'Apenas consultas aprovadas podem ser remarcadas.',
        });
      }

      if (atual.presenca_status !== 'pendente') {
        await transaction.rollback();
        return res.status(409).json({
          message:
            'Consultas já concluídas ou marcadas como falta não podem ser remarcadas.',
        });
      }

      if (atual.horario_id === novoHorarioId) {
        await transaction.rollback();
        return res
          .status(400)
          .json({ message: 'Selecione um horário diferente do atual.' });
      }

      const novoRows = await sequelize.query<{
        id: number;
        data: string;
        hora_inicio: string;
        hora_fim: string;
        status: string;
      }>(
        `SELECT id, TO_CHAR(data, 'YYYY-MM-DD') AS data, hora_inicio, hora_fim, status
         FROM horarios_disponiveis
         WHERE id = :novoHorarioId
           AND tenant_id = :tenantId
         FOR UPDATE`,
        {
          replacements: { novoHorarioId, tenantId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const novoHorario = novoRows[0];
      if (!novoHorario) {
        await transaction.rollback();
        return res
          .status(404)
          .json({ message: 'Novo horário não encontrado.' });
      }

      if (
        novoHorario.status !== 'livre' ||
        ehHorarioEncerrado(novoHorario.data, novoHorario.hora_inicio)
      ) {
        await transaction.rollback();
        return res.status(409).json({
          message: 'O horário selecionado não está mais disponível.',
        });
      }

      const statusAntigo = ehHorarioEncerrado(
        atual.data_atual,
        atual.hora_inicio_atual
      )
        ? 'encerrado'
        : 'livre';

      await sequelize.query(
        `UPDATE horarios_disponiveis
         SET status = :statusAntigo
         WHERE id = :horarioAntigoId
           AND tenant_id = :tenantId`,
        {
          replacements: {
            statusAntigo,
            horarioAntigoId: atual.horario_id,
            tenantId,
          },
          transaction,
        }
      );

      await sequelize.query(
        `UPDATE horarios_disponiveis
         SET status = 'ocupado'
         WHERE id = :novoHorarioId
           AND tenant_id = :tenantId`,
        {
          replacements: { novoHorarioId, tenantId },
          transaction,
        }
      );

      await sequelize.query(
        `UPDATE agendamentos
         SET horario_id = :novoHorarioId,
             confirmacao_status = 'aguardando',
             atualizado_em = NOW()
         WHERE id = :agendamentoId
           AND tenant_id = :tenantId`,
        {
          replacements: { novoHorarioId, agendamentoId, tenantId },
          transaction,
        }
      );

      await transaction.commit();
      return res.status(200).json({
        message: 'Sessão remarcada com sucesso.',
        novo_horario: novoHorario,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao remarcar sessão:', error);
      return res.status(500).json({ message: 'Erro ao remarcar sessão.' });
    }
  }
}

export default new AgendamentoController();