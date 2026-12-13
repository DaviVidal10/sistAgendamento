import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Op, UniqueConstraintError } from 'sequelize';
import { authConfig, TokenPayload } from '../config/auth';
import { ConfiguracaoClinica, Tenant } from '../models';
import { MENSAGEM_FECHAMENTO_PADRAO } from '../models/ConfiguracaoClinica';
import { obterConfiguracoesClinica } from '../utils/agendaHelpers';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUGS_RESERVADOS = new Set([
  'admin',
  'agenda',
  'api',
  'auth',
  'cadastro',
  'configuracoes',
  'confirmar',
  'financeiro',
  'health',
  'inicio',
  'login',
  'pacientes',
  'servicos',
  'solicitacoes',
]);

function normalizarSlug(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

class ConfiguracaoController {
  async obterPublica(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;

    try {
      const [config, tenant] = await Promise.all([
        obterConfiguracoesClinica(tenantId),
        Tenant.findByPk(tenantId, {
          attributes: ['id', 'nome', 'slug', 'tipo'],
        }),
      ]);

      return res.status(200).json({
        nome_clinica: tenant?.nome || config.nome_clinica,
        antecedencia_minima_minutos: config.antecedencia_minima_minutos ?? 120,
        tenant_slug: tenant?.slug || req.usuario?.tenant_slug || 'padrao',
        tenant_tipo: tenant?.tipo || req.usuario?.tenant_tipo || 'autonomo',
      });
    } catch (error) {
      console.error('Erro ao carregar regras públicas da agenda:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao carregar regras da agenda.' });
    }
  }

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
      antecedencia_minima_minutos,
      chave_pix,
      mensagem_fechamento,
      tenant_tipo,
      tenant_slug,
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

      let novaAntecedencia = atual.antecedencia_minima_minutos ?? 120;
      if (antecedencia_minima_minutos !== undefined) {
        const valorNum = Number(antecedencia_minima_minutos);
        if (
          !Number.isInteger(valorNum) ||
          valorNum < 0 ||
          valorNum > 10080
        ) {
          return res.status(400).json({
            message:
              'A antecedência mínima deve estar entre 0 e 10.080 minutos (7 dias).',
          });
        }
        novaAntecedencia = valorNum;
      }

      const tenant = await Tenant.findByPk(tenantId);
      let novoSlug = tenant?.slug || req.usuario?.tenant_slug || 'padrao';

      if (tenant_slug !== undefined) {
        const slugNormalizado = normalizarSlug(String(tenant_slug || ''));
        if (
          slugNormalizado.length < 3 ||
          slugNormalizado.length > 60 ||
          !SLUG_REGEX.test(slugNormalizado)
        ) {
          return res.status(400).json({
            message:
              'O link personalizado deve ter entre 3 e 60 caracteres usando apenas letras minúsculas, números e hífen (ex.: eliane-arruda).',
          });
        }

        if (SLUGS_RESERVADOS.has(slugNormalizado)) {
          return res.status(400).json({
            message:
              'Este identificador é reservado pelo sistema. Escolha outro nome para o seu link.',
          });
        }

        if (tenant && slugNormalizado !== tenant.slug) {
          const emUso = await Tenant.findOne({
            where: {
              slug: slugNormalizado,
              id: { [Op.ne]: tenantId },
            },
          });
          if (emUso) {
            return res.status(409).json({
              message:
                'Este link personalizado já está em uso por outra agenda. Escolha outro identificador.',
            });
          }
        }

        novoSlug = slugNormalizado;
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
        antecedencia_minima_minutos: novaAntecedencia,
        chave_pix: novaChavePix,
        mensagem_fechamento: novaMensagem,
        atualizado_em: new Date(),
      });

      const slugMudou = Boolean(tenant && novoSlug !== tenant.slug);
      const tipoMudou = Boolean(
        tenant && tenant_tipo && tenant_tipo !== tenant.tipo
      );

      if (tenant) {
        await tenant.update({
          nome: novoNome,
          slug: novoSlug,
          ...(tenant_tipo ? { tipo: tenant_tipo } : {}),
          atualizado_em: new Date(),
        });
      }

      let novoToken: string | undefined;
      if ((slugMudou || tipoMudou) && req.usuario && tenant) {
        const novoPayload: TokenPayload = {
          id: req.usuario.id,
          tenant_id: tenant.id,
          tenant_slug: tenant.slug,
          tenant_tipo: tenant.tipo,
          email: req.usuario.email,
          nome: req.usuario.nome,
          perfil: req.usuario.perfil,
          perfil_usuario_id: req.usuario.perfil_usuario_id,
          tipo: req.usuario.tipo,
        };
        novoToken = jwt.sign(novoPayload, authConfig.secret, {
          expiresIn: authConfig.expiresIn,
        });
      }

      return res.status(200).json({
        message: 'Configurações atualizadas com sucesso.',
        ...(novoToken ? { token: novoToken } : {}),
        configuracoes: {
          ...registro.get({ plain: true }),
          tenant_slug: tenant?.slug || novoSlug,
          tenant_tipo: tenant?.tipo || req.usuario?.tenant_tipo || 'autonomo',
        },
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        return res.status(409).json({
          message:
            'Este link personalizado já está em uso por outra agenda. Escolha outro identificador.',
        });
      }
      console.error('Erro ao salvar configurações:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao salvar configurações.' });
    }
  }
}

export default new ConfiguracaoController();
