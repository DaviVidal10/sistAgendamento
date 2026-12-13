import { Request, Response } from 'express';
import { ConfiguracaoClinica, Tenant } from '../models';
import { MENSAGEM_FECHAMENTO_PADRAO } from '../models/ConfiguracaoClinica';
import { obterConfiguracoesClinica } from '../utils/agendaHelpers';

class ConfiguracaoController {
  async obter(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;

    try {
      const [config, tenant] = await Promise.all([
        obterConfiguracoesClinica(tenantId),
        Tenant.findByPk(tenantId, {
          attributes: ['id', 'nome', 'slug', 'tipo'],
        }),
      ]);

      return res.status(200).json({
        ...config,
        tenant_slug: tenant?.slug || req.usuario?.tenant_slug,
        tenant_tipo: tenant?.tipo || req.usuario?.tenant_tipo || 'autonomo',
      });
    } catch (error) {
      console.error('Erro ao carregar configurações:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao carregar configurações.' });
    }
  }

  async atualizar(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const {
      nome_clinica,
      modelo_cobranca,
      momento_cobranca,
      cobrar_falta,
      chave_pix,
      mensagem_fechamento,
      tenant_tipo,
    } = req.body || {};

    try {
      const atual = await obterConfiguracoesClinica(tenantId);

      const novoNome =
        nome_clinica !== undefined
          ? String(nome_clinica).trim()
          : atual.nome_clinica;
      if (!novoNome) {
        return res.status(400).json({
          message: 'Informe o nome do profissional ou clínica.',
        });
      }

      const novoModelo =
        modelo_cobranca !== undefined ? modelo_cobranca : atual.modelo_cobranca;
      if (!['mensal', 'por_sessao'].includes(novoModelo)) {
        return res.status(400).json({
          message: "modelo_cobranca deve ser 'mensal' ou 'por_sessao'.",
        });
      }

      const novoMomento =
        momento_cobranca !== undefined
          ? momento_cobranca
          : atual.momento_cobranca;
      if (!['pos_sessao', 'agendamento'].includes(novoMomento)) {
        return res.status(400).json({
          message: "momento_cobranca deve ser 'pos_sessao' ou 'agendamento'.",
        });
      }

      if (
        tenant_tipo !== undefined &&
        !['autonomo', 'clinica'].includes(tenant_tipo)
      ) {
        return res.status(400).json({
          message: "tenant_tipo deve ser 'autonomo' ou 'clinica'.",
        });
      }

      const novoCobrarFalta =
        cobrar_falta !== undefined
          ? Boolean(cobrar_falta)
          : atual.cobrar_falta;

      const novaChavePix =
        chave_pix !== undefined
          ? String(chave_pix || '').trim() || null
          : atual.chave_pix;

      const novaMensagem =
        mensagem_fechamento !== undefined
          ? String(mensagem_fechamento || '').trim() ||
            MENSAGEM_FECHAMENTO_PADRAO
          : atual.mensagem_fechamento;

      const registro = await ConfiguracaoClinica.findOne({
        where: { id: atual.id, tenant_id: tenantId },
      });
      if (!registro) {
        return res
          .status(404)
          .json({ message: 'Configurações não encontradas.' });
      }

      await registro.update({
        nome_clinica: novoNome,
        modelo_cobranca: novoModelo,
        momento_cobranca: novoMomento,
        cobrar_falta: novoCobrarFalta,
        chave_pix: novaChavePix,
        mensagem_fechamento: novaMensagem,
        atualizado_em: new Date(),
      });

      const tenant = await Tenant.findByPk(tenantId);
      if (tenant) {
        await tenant.update({
          nome: novoNome,
          ...(tenant_tipo ? { tipo: tenant_tipo } : {}),
          atualizado_em: new Date(),
        });
      }

      return res.status(200).json({
        message: 'Configurações atualizadas com sucesso.',
        configuracoes: {
          ...registro.get({ plain: true }),
          tenant_slug: tenant?.slug || req.usuario?.tenant_slug,
          tenant_tipo: tenant?.tipo || req.usuario?.tenant_tipo || 'autonomo',
        },
      });
    } catch (error) {
      console.error('Erro ao salvar configurações:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao salvar configurações.' });
    }
  }
}

export default new ConfiguracaoController();
