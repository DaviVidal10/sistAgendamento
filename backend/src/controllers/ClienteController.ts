import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { PerfilUsuario, sequelize, Usuario } from '../models';
import { obterAgoraClinica } from '../utils/agendaHelpers';

class ClienteController {
  async listar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const incluirInativos = req.query.incluir_inativos === 'true';
    const agora = obterAgoraClinica();

    try {
      const filtroAtivo = incluirInativos ? '' : 'AND u.ativo = TRUE';
      const clientes = await sequelize.query(
        `SELECT
          u.id,
          u.nome,
          u.email,
          u.telefone,
          u.valor_sessao_padrao_centavos,
          u.ativo,
          u.criado_em,
          COUNT(a.id) FILTER (WHERE a.status != 'recusado')::int AS total_agendamentos,
          COUNT(a.id) FILTER (WHERE a.status = 'aprovado' AND a.presenca_status = 'concluida')::int AS total_concluidas,
          COUNT(a.id) FILTER (WHERE a.status = 'aprovado' AND a.presenca_status = 'falta')::int AS total_faltas,
          BOOL_OR(
            a.presenca_status IN ('concluida', 'falta')
            OR a.pagamento_status = 'pago'
            OR (a.nota_privada IS NOT NULL AND TRIM(a.nota_privada) != '')
          ) AS possui_historico_protegido,
          MIN(TO_CHAR(h.data, 'YYYY-MM-DD') || ' ' || TO_CHAR(h.hora_inicio, 'HH24:MI'))
            FILTER (
              WHERE a.status IN ('aprovado', 'pendente')
                AND h.status NOT IN ('cancelado', 'encerrado')
                AND h.data >= :hoje::date
            ) AS proxima_consulta
        FROM usuarios u
        LEFT JOIN agendamentos a ON a.cliente_id = u.id AND a.tenant_id = :tenantId
        LEFT JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
        WHERE u.tenant_id = :tenantId
          AND u.tipo = 'cliente' ${filtroAtivo}
        GROUP BY u.id
        ORDER BY u.ativo DESC, u.nome ASC`,
        {
          replacements: { tenantId, hoje: agora.dataSQL },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json(clientes);
    } catch (error) {
      console.error('Erro ao listar clientes:', error);
      return res.status(500).json({ message: 'Erro ao listar clientes.' });
    }
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const {
      nome,
      email,
      telefone,
      senha,
      valor_sessao_padrao_centavos,
    } = req.body || {};

    if (!nome?.trim() || !email?.trim()) {
      return res
        .status(400)
        .json({ message: 'Informe nome e e-mail do paciente.' });
    }

    let valorPadraoCentavos: number | null = null;
    if (
      valor_sessao_padrao_centavos !== undefined &&
      valor_sessao_padrao_centavos !== null &&
      valor_sessao_padrao_centavos !== ''
    ) {
      const valorNum = Number(valor_sessao_padrao_centavos);
      if (!Number.isInteger(valorNum) || valorNum < 0 || valorNum > 100000000) {
        return res
          .status(400)
          .json({ message: 'Valor padrão da sessão inválido.' });
      }
      valorPadraoCentavos = valorNum;
    }

    try {
      const senhaInformada =
        typeof senha === 'string' ? senha.trim() : '';
      const senhaGerada = senhaInformada
        ? null
        : crypto.randomBytes(4).toString('hex');
      const senhaBase = senhaInformada || senhaGerada!;
      const senhaHash = await bcrypt.hash(senhaBase, 10);
      const telefoneLimpo = telefone ? String(telefone).trim() || null : null;

      const perfilCliente = await PerfilUsuario.findOne({
        where: { nome: 'cliente' },
      });

      const criado = await Usuario.create({
        tenant_id: tenantId,
        nome: String(nome).trim(),
        email: String(email).trim().toLowerCase(),
        senha_hash: senhaHash,
        tipo: 'cliente',
        perfil_usuario_id: perfilCliente ? perfilCliente.id : null,
        ativo: true,
        telefone: telefoneLimpo,
        valor_sessao_padrao_centavos: valorPadraoCentavos,
      });

      return res.status(201).json({
        message: senhaGerada
          ? 'Paciente cadastrado com senha temporária gerada.'
          : 'Paciente cadastrado com sucesso.',
        senha_temporaria: senhaGerada,
        paciente: {
          id: criado.id,
          nome: criado.nome,
          email: criado.email,
          telefone: criado.telefone,
          valor_sessao_padrao_centavos: criado.valor_sessao_padrao_centavos,
          tipo: criado.tipo,
          criado_em: criado.criado_em,
          total_agendamentos: 0,
          total_concluidas: 0,
          total_faltas: 0,
          proxima_consulta: null,
        },
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        return res
          .status(409)
          .json({ message: 'Este e-mail já está cadastrado.' });
      }
      console.error('Erro ao cadastrar paciente:', error);
      return res.status(500).json({ message: 'Erro ao cadastrar paciente.' });
    }
  }

  async atualizar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const {
      nome,
      email,
      telefone,
      senha,
      valor_sessao_padrao_centavos,
    } = req.body || {};

    if (!nome?.trim() || !email?.trim()) {
      return res
        .status(400)
        .json({ message: 'Informe nome e e-mail do paciente.' });
    }

    let valorPadraoInformado = false;
    let valorPadraoCentavos: number | null = null;
    if (valor_sessao_padrao_centavos !== undefined) {
      valorPadraoInformado = true;
      if (
        valor_sessao_padrao_centavos === null ||
        valor_sessao_padrao_centavos === ''
      ) {
        valorPadraoCentavos = null;
      } else {
        const valorNum = Number(valor_sessao_padrao_centavos);
        if (
          !Number.isInteger(valorNum) ||
          valorNum < 0 ||
          valorNum > 100000000
        ) {
          return res
            .status(400)
            .json({ message: 'Valor padrão da sessão inválido.' });
        }
        valorPadraoCentavos = valorNum;
      }
    }

    try {
      const paciente = await Usuario.findOne({
        where: {
          id: Number(id),
          tenant_id: tenantId,
          tipo: 'cliente',
          ativo: true,
        },
      });

      if (!paciente) {
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      const telefoneLimpo = telefone ? String(telefone).trim() || null : null;
      const senhaNova = typeof senha === 'string' ? senha.trim() : '';

      const dadosAtualizacao: {
        nome: string;
        email: string;
        telefone: string | null;
        valor_sessao_padrao_centavos?: number | null;
        senha_hash?: string;
      } = {
        nome: String(nome).trim(),
        email: String(email).trim().toLowerCase(),
        telefone: telefoneLimpo,
      };

      if (valorPadraoInformado) {
        dadosAtualizacao.valor_sessao_padrao_centavos = valorPadraoCentavos;
      }

      if (senhaNova) {
        dadosAtualizacao.senha_hash = await bcrypt.hash(senhaNova, 10);
      }

      await paciente.update(dadosAtualizacao);

      return res.status(200).json({
        message: senhaNova
          ? 'Dados e senha do paciente atualizados com sucesso.'
          : 'Dados do paciente atualizados com sucesso.',
        paciente: {
          id: paciente.id,
          nome: paciente.nome,
          email: paciente.email,
          telefone: paciente.telefone,
          valor_sessao_padrao_centavos: paciente.valor_sessao_padrao_centavos,
          tipo: paciente.tipo,
          criado_em: paciente.criado_em,
        },
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        return res.status(409).json({
          message: 'Este e-mail já está em uso por outro usuário.',
        });
      }
      console.error('Erro ao atualizar paciente:', error);
      return res.status(500).json({ message: 'Erro ao atualizar paciente.' });
    }
  }

  async listarAgendamentos(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;

    try {
      const paciente = await Usuario.findOne({
        where: { id: Number(id), tenant_id: tenantId, tipo: 'cliente' },
        attributes: [
          'id',
          'nome',
          'email',
          'telefone',
          'valor_sessao_padrao_centavos',
          'criado_em',
        ],
      });

      if (!paciente) {
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      const agendamentos = await sequelize.query(
        `SELECT
          a.id,
          a.horario_id,
          a.servico_id,
          s.nome AS servico_nome,
          s.valor_centavos AS servico_valor_centavos,
          a.status AS status_agendamento,
          a.confirmacao_status,
          a.presenca_status,
          a.mensagem_admin,
          a.nota_privada,
          a.nota_atualizada_em,
          COALESCE(a.valor_cobrado_centavos, u.valor_sessao_padrao_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos,
          a.pagamento_status,
          a.forma_pagamento,
          a.pago_em,
          a.recorrente,
          a.atualizado_em,
          TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
          h.hora_inicio,
          h.hora_fim,
          h.status AS status_horario
        FROM agendamentos a
        JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
        JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
        LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
        WHERE a.cliente_id = :clienteId
          AND a.tenant_id = :tenantId
        ORDER BY h.data DESC, h.hora_inicio DESC`,
        {
          replacements: { clienteId: Number(id), tenantId },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json({
        paciente: paciente.get({ plain: true }),
        agendamentos,
      });
    } catch (error) {
      console.error('Erro ao buscar histórico do paciente:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao buscar histórico do paciente.' });
    }
  }

  async alterarStatus(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const pacienteId = Number(req.params.id);
    const { ativo } = req.body || {};

    if (!Number.isInteger(pacienteId) || pacienteId <= 0) {
      return res.status(400).json({ message: 'ID de paciente inválido.' });
    }

    if (typeof ativo !== 'boolean') {
      return res
        .status(400)
        .json({ message: 'Informe o campo ativo (true ou false).' });
    }

    const agora = obterAgoraClinica();
    const transaction = await sequelize.transaction();
    try {
      const paciente = await Usuario.findOne({
        where: { id: pacienteId, tenant_id: tenantId, tipo: 'cliente' },
        transaction,
      });

      if (!paciente) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      let vagasLiberadas = 0;

      if (!ativo) {
        // Ao arquivar: libera apenas vagas futuras ocupadas/pendentes, preservando todo o histórico passado
        const horariosFuturos = await sequelize.query<{ id: number }>(
          `SELECT DISTINCT h.id
           FROM horarios_disponiveis h
           JOIN agendamentos a ON a.horario_id = h.id AND a.tenant_id = :tenantId
           WHERE h.tenant_id = :tenantId
             AND a.cliente_id = :clienteId
             AND a.status IN ('aprovado', 'pendente')
             AND a.presenca_status = 'pendente'
             AND (
               h.data > :hoje::date
               OR (h.data = :hoje::date AND h.hora_inicio > :horaAtual::time)
             )
             AND h.status IN ('ocupado', 'pendente')`,
          {
            replacements: {
              tenantId,
              clienteId: pacienteId,
              hoje: agora.dataSQL,
              horaAtual: agora.horaSQL,
            },
            type: QueryTypes.SELECT,
            transaction,
          }
        );

        const idsFuturos = horariosFuturos.map((h) => h.id);
        vagasLiberadas = idsFuturos.length;

        if (idsFuturos.length > 0) {
          await sequelize.query(
            `UPDATE agendamentos
             SET status = 'recusado',
                 mensagem_admin = COALESCE(mensagem_admin, 'Paciente arquivado pelo administrador.'),
                 atualizado_em = NOW()
             WHERE tenant_id = :tenantId
               AND cliente_id = :clienteId
               AND horario_id IN (:idsFuturos)
               AND status IN ('aprovado', 'pendente')`,
            {
              replacements: { tenantId, clienteId: pacienteId, idsFuturos },
              transaction,
            }
          );

          await sequelize.query(
            `UPDATE horarios_disponiveis
             SET status = 'livre', grupo_recorrencia_id = NULL
             WHERE tenant_id = :tenantId
               AND id IN (:idsFuturos)`,
            {
              replacements: { tenantId, idsFuturos },
              transaction,
            }
          );
        }
      }

      await paciente.update({ ativo }, { transaction });
      await transaction.commit();

      const mensagem = ativo
        ? `Paciente "${paciente.nome}" reativado com sucesso.`
        : vagasLiberadas > 0
          ? `Paciente "${paciente.nome}" arquivado (${vagasLiberadas} vaga(s) futura(s) liberada(s)). Histórico preservado.`
          : `Paciente "${paciente.nome}" arquivado. Histórico financeiro e clínico preservados.`;

      return res.status(200).json({
        message: mensagem,
        ativo,
        vagas_liberadas: vagasLiberadas,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao alterar status do paciente:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao alterar status do paciente.' });
    }
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const pacienteId = Number(req.params.id);

    if (!Number.isInteger(pacienteId) || pacienteId <= 0) {
      return res.status(400).json({ message: 'ID de paciente inválido.' });
    }

    const agora = obterAgoraClinica();
    const transaction = await sequelize.transaction();
    try {
      const paciente = await Usuario.findOne({
        where: { id: pacienteId, tenant_id: tenantId, tipo: 'cliente' },
        transaction,
      });

      if (!paciente) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      // Protege histórico clínico e financeiro: impede hard delete se já houver atendimentos realizados, pagos ou evoluções
      const [historicoProtegido] = await sequelize.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM agendamentos
         WHERE tenant_id = :tenantId
           AND cliente_id = :clienteId
           AND (
             presenca_status IN ('concluida', 'falta')
             OR pagamento_status = 'pago'
             OR (nota_privada IS NOT NULL AND TRIM(nota_privada) != '')
           )`,
        {
          replacements: { tenantId, clienteId: pacienteId },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      if ((historicoProtegido?.total || 0) > 0) {
        await transaction.rollback();
        return res.status(409).json({
          message:
            'Este paciente já possui histórico clínico ou financeiro e não pode ser excluído definitivamente. Use a opção Arquivar para preservar seus registros.',
        });
      }

      // 1. Libera horários futuros (ou encerra passados) que estavam ocupados ou pendentes por este paciente
      await sequelize.query(
        `UPDATE horarios_disponiveis h
         SET status = CASE
               WHEN h.data < :hoje::date
                 OR (h.data = :hoje::date AND h.hora_inicio <= :horaAtual::time)
               THEN 'encerrado'
               ELSE 'livre'
             END,
             grupo_recorrencia_id = NULL
         WHERE h.tenant_id = :tenantId
           AND h.status IN ('ocupado', 'pendente')
           AND EXISTS (
             SELECT 1 FROM agendamentos a
             WHERE a.horario_id = h.id
               AND a.tenant_id = :tenantId
               AND a.cliente_id = :clienteId
               AND a.status IN ('aprovado', 'pendente')
           )`,
        {
          replacements: {
            tenantId,
            clienteId: pacienteId,
            hoje: agora.dataSQL,
            horaAtual: agora.horaSQL,
          },
          transaction,
        }
      );

      // 2. Remove os agendamentos vinculados ao paciente
      await sequelize.query(
        `DELETE FROM agendamentos WHERE tenant_id = :tenantId AND cliente_id = :clienteId`,
        { replacements: { tenantId, clienteId: pacienteId }, transaction }
      );

      // 3. Remove a conta do paciente
      await paciente.destroy({ transaction });

      await transaction.commit();
      return res.status(200).json({
        message: `Paciente "${paciente.nome}" excluído definitivamente.`,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao excluir paciente:', error);
      return res.status(500).json({ message: 'Erro ao excluir paciente.' });
    }
  }
}

export default new ClienteController();