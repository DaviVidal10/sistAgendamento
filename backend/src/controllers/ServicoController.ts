import { Request, Response } from 'express';
import { Servico } from '../models';

class ServicoController {
  async listar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const ehAdmin =
      req.usuario?.perfil === 'admin' || req.usuario?.tipo === 'admin';

    try {
      const servicos = await Servico.findAll({
        where: ehAdmin
          ? { tenant_id: tenantId }
          : { tenant_id: tenantId, ativo: true },
        order: ehAdmin
          ? [
              ['ativo', 'DESC'],
              ['nome', 'ASC'],
            ]
          : [['nome', 'ASC']],
      });

      return res.status(200).json(servicos);
    } catch (error) {
      console.error('Erro ao listar serviços:', error);
      return res.status(500).json({ message: 'Erro ao listar serviços.' });
    }
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const {
      nome,
      descricao,
      duracao_minutos,
      valor_centavos = 0,
    } = req.body || {};

    if (!nome?.trim()) {
      return res.status(400).json({ message: 'Informe o nome do serviço.' });
    }

    const duracao = Number(duracao_minutos);
    if (!Number.isInteger(duracao) || duracao < 10 || duracao > 480) {
      return res
        .status(400)
        .json({ message: 'A duração deve estar entre 10 e 480 minutos.' });
    }

    const valor = Number(valor_centavos);
    if (!Number.isInteger(valor) || valor < 0) {
      return res
        .status(400)
        .json({ message: 'O valor do serviço é inválido.' });
    }

    try {
      const descLimpa =
        descricao && String(descricao).trim()
          ? String(descricao).trim()
          : null;

      const servico = await Servico.create({
        tenant_id: tenantId,
        nome: String(nome).trim(),
        descricao: descLimpa,
        duracao_minutos: duracao,
        valor_centavos: valor,
        ativo: true,
      });

      return res.status(201).json({
        message: 'Serviço cadastrado com sucesso.',
        servico,
      });
    } catch (error) {
      console.error('Erro ao cadastrar serviço:', error);
      return res.status(500).json({ message: 'Erro ao cadastrar serviço.' });
    }
  }

  async atualizar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { nome, descricao, duracao_minutos, valor_centavos, ativo } =
      req.body || {};

    try {
      const atual = await Servico.findOne({
        where: { id: Number(id), tenant_id: tenantId },
      });
      if (!atual) {
        return res.status(404).json({ message: 'Serviço não encontrado.' });
      }

      const novoNome =
        nome !== undefined ? String(nome).trim() : atual.nome;
      if (!novoNome) {
        return res
          .status(400)
          .json({ message: 'O nome do serviço não pode ficar vazio.' });
      }

      const novaDuracao =
        duracao_minutos !== undefined
          ? Number(duracao_minutos)
          : atual.duracao_minutos;
      if (
        !Number.isInteger(novaDuracao) ||
        novaDuracao < 10 ||
        novaDuracao > 480
      ) {
        return res
          .status(400)
          .json({ message: 'A duração deve estar entre 10 e 480 minutos.' });
      }

      const novoValor =
        valor_centavos !== undefined
          ? Number(valor_centavos)
          : atual.valor_centavos;
      if (!Number.isInteger(novoValor) || novoValor < 0) {
        return res
          .status(400)
          .json({ message: 'O valor do serviço é inválido.' });
      }

      const novaDesc =
        descricao !== undefined
          ? String(descricao).trim() || null
          : atual.descricao;
      const novoAtivo = ativo !== undefined ? Boolean(ativo) : atual.ativo;

      await atual.update({
        nome: novoNome,
        descricao: novaDesc,
        duracao_minutos: novaDuracao,
        valor_centavos: novoValor,
        ativo: novoAtivo,
      });

      return res.status(200).json({
        message: 'Serviço atualizado com sucesso.',
        servico: atual,
      });
    } catch (error) {
      console.error('Erro ao atualizar serviço:', error);
      return res.status(500).json({ message: 'Erro ao atualizar serviço.' });
    }
  }
}

export default new ServicoController();