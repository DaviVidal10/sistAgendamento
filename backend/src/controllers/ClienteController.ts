import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { PerfilUsuario, sequelize, Usuario } from '../models';

class ClienteController {
  async listar(_req: Request, res: Response): Promise<Response> {
    try {
      const clientes = await sequelize.query(
        `SELECT
          u.id,
          u.nome,
          u.email,
          u.telefone,
          u.criado_em,
          COUNT(a.id) FILTER (WHERE a.status != 'recusado')::int AS total_agendamentos,
          COUNT(a.id) FILTER (WHERE a.status = 'aprovado' AND a.presenca_status = 'concluida')::int AS total_concluidas,
          COUNT(a.id) FILTER (WHERE a.status = 'aprovado' AND a.presenca_status = 'falta')::int AS total_faltas,
          MIN(TO_CHAR(h.data, 'YYYY-MM-DD') || ' ' || TO_CHAR(h.hora_inicio, 'HH24:MI'))
            FILTER (
              WHERE a.status IN ('aprovado', 'pendente')
                AND h.status != 'cancelado'
                AND h.data >= CURRENT_DATE
            ) AS proxima_consulta
        FROM usuarios u
        LEFT JOIN agendamentos a ON a.cliente_id = u.id
        LEFT JOIN horarios_disponiveis h ON h.id = a.horario_id
        WHERE u.tipo = 'cliente' AND u.ativo = TRUE
        GROUP BY u.id
        ORDER BY u.nome ASC`,
        { type: QueryTypes.SELECT }
      );

      return res.status(200).json(clientes);
    } catch (error) {
      console.error('Erro ao listar clientes:', error);
      return res.status(500).json({ message: 'Erro ao listar clientes.' });
    }
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const { nome, email, telefone, senha } = req.body || {};

    if (!nome?.trim() || !email?.trim()) {
      return res
        .status(400)
        .json({ message: 'Informe nome e e-mail do paciente.' });
    }

    try {
      const senhaBase = senha?.trim() || crypto.randomBytes(16).toString('hex');
      const senhaHash = await bcrypt.hash(String(senhaBase), 10);
      const telefoneLimpo = telefone ? String(telefone).trim() || null : null;

      const perfilCliente = await PerfilUsuario.findOne({
        where: { nome: 'cliente' },
      });

      const criado = await Usuario.create({
        nome: String(nome).trim(),
        email: String(email).trim().toLowerCase(),
        senha_hash: senhaHash,
        tipo: 'cliente',
        perfil_usuario_id: perfilCliente ? perfilCliente.id : null,
        ativo: true,
        telefone: telefoneLimpo,
      });

      return res.status(201).json({
        message: 'Paciente cadastrado com sucesso.',
        paciente: {
          id: criado.id,
          nome: criado.nome,
          email: criado.email,
          telefone: criado.telefone,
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
    const { id } = req.params;
    const { nome, email, telefone } = req.body || {};

    if (!nome?.trim() || !email?.trim()) {
      return res
        .status(400)
        .json({ message: 'Informe nome e e-mail do paciente.' });
    }

    try {
      const paciente = await Usuario.findOne({
        where: { id: Number(id), tipo: 'cliente', ativo: true },
      });

      if (!paciente) {
        return res.status(404).json({ message: 'Paciente não encontrado.' });
      }

      const telefoneLimpo = telefone ? String(telefone).trim() || null : null;

      await paciente.update({
        nome: String(nome).trim(),
        email: String(email).trim().toLowerCase(),
        telefone: telefoneLimpo,
      });

      return res.status(200).json({
        message: 'Dados do paciente atualizados com sucesso.',
        paciente: {
          id: paciente.id,
          nome: paciente.nome,
          email: paciente.email,
          telefone: paciente.telefone,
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
    const { id } = req.params;

    try {
      const paciente = await Usuario.findOne({
        where: { id: Number(id), tipo: 'cliente' },
        attributes: ['id', 'nome', 'email', 'telefone', 'criado_em'],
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
          COALESCE(a.valor_cobrado_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos,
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
        JOIN horarios_disponiveis h ON h.id = a.horario_id
        LEFT JOIN servicos s ON s.id = a.servico_id
        WHERE a.cliente_id = :clienteId
        ORDER BY h.data DESC, h.hora_inicio DESC`,
        {
          replacements: { clienteId: Number(id) },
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
}

export default new ClienteController();