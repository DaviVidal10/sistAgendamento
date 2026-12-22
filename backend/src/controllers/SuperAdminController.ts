import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import {
  ConfiguracaoClinica,
  PerfilUsuario,
  sequelize,
  Tenant,
  Usuario,
} from '../models';
import { MENSAGEM_FECHAMENTO_PADRAO } from '../models/ConfiguracaoClinica';
import { formatarDataSQL } from '../utils/agendaHelpers';

const SLUGS_RESERVADOS = new Set([
  'admin',
  'superadmin',
  'api',
  'auth',
  'agenda',
  'login',
  'cadastro',
  'confirmar',
  'health',
  'static',
  'public',
  'app',
  'sistema',
]);

function sanitizarSlug(valor: string): string {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function registrarAuditoria(
  req: Request,
  acao: string,
  entidade: string,
  entidadeId: number | null,
  tenantIdAlvo: number | null,
  detalhes: Record<string, unknown> | null = null
): Promise<void> {
  try {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || null;

    await sequelize.query(
      `INSERT INTO logs_auditoria (ator_usuario_id, tenant_id_alvo, acao, entidade, entidade_id, detalhes, ip)
       VALUES (:atorId, :tenantIdAlvo, :acao, :entidade, :entidadeId, :detalhes::jsonb, :ip)`,
      {
        replacements: {
          atorId: req.usuario?.id ?? null,
          tenantIdAlvo,
          acao,
          entidade,
          entidadeId,
          detalhes: detalhes ? JSON.stringify(detalhes) : null,
          ip: ip ? ip.slice(0, 64) : null,
        },
      }
    );
  } catch (error) {
    console.error('Erro ao gravar log de auditoria:', error);
  }
}

class SuperAdminController {
  async obterVisaoGeral(_req: Request, res: Response): Promise<Response> {
    try {
      const agora = new Date();
      const inicioMes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-01`;
      const fimExclusivo = formatarDataSQL(
        new Date(agora.getFullYear(), agora.getMonth() + 1, 1)
      );

      const [resumoRows] = await Promise.all([
        sequelize.query<{
          total_tenants: number;
          tenants_ativos: number;
          tenants_suspensos: number;
          total_admins: number;
          total_pacientes: number;
          agendamentos_mes: number;
        }>(
          `SELECT
            (SELECT COUNT(*)::int FROM tenants) AS total_tenants,
            (SELECT COUNT(*)::int FROM tenants WHERE ativo = TRUE) AS tenants_ativos,
            (SELECT COUNT(*)::int FROM tenants WHERE ativo = FALSE) AS tenants_suspensos,
            (SELECT COUNT(*)::int FROM usuarios WHERE tipo = 'admin' AND ativo = TRUE) AS total_admins,
            (SELECT COUNT(*)::int FROM usuarios WHERE tipo = 'cliente' AND ativo = TRUE) AS total_pacientes,
            (
              SELECT COUNT(*)::int
              FROM agendamentos a
              JOIN horarios_disponiveis h ON h.id = a.horario_id
              WHERE a.status = 'aprovado'
                AND h.status != 'cancelado'
                AND h.data >= :inicioMes::date
                AND h.data < :fimExclusivo::date
            ) AS agendamentos_mes`,
          {
            replacements: { inicioMes, fimExclusivo },
            type: QueryTypes.SELECT,
          }
        ),
      ]);

      return res.status(200).json({
        ...(resumoRows[0] || {
          total_tenants: 0,
          tenants_ativos: 0,
          tenants_suspensos: 0,
          total_admins: 0,
          total_pacientes: 0,
          agendamentos_mes: 0,
        }),
        banco_online: true,
        atualizado_em: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Erro ao carregar visão geral do superadmin:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao carregar visão geral da plataforma.' });
    }
  }

  async listarTenants(_req: Request, res: Response): Promise<Response> {
    try {
      const agora = new Date();
      const inicioMes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-01`;
      const fimExclusivo = formatarDataSQL(
        new Date(agora.getFullYear(), agora.getMonth() + 1, 1)
      );

      const tenants = await sequelize.query(
        `SELECT
          t.id,
          t.nome,
          t.slug,
          t.tipo,
          t.ativo,
          t.criado_em,
          adm.id AS admin_id,
          adm.nome AS admin_nome,
          adm.email AS admin_email,
          (
            SELECT COUNT(*)::int
            FROM usuarios u
            WHERE u.tenant_id = t.id AND u.tipo = 'cliente' AND u.ativo = TRUE
          ) AS total_pacientes,
          (
            SELECT COUNT(*)::int
            FROM agendamentos a
            JOIN horarios_disponiveis h ON h.id = a.horario_id
            WHERE a.tenant_id = t.id
              AND a.status = 'aprovado'
              AND h.status != 'cancelado'
              AND h.data >= :inicioMes::date
              AND h.data < :fimExclusivo::date
          ) AS total_agendamentos_mes
        FROM tenants t
        LEFT JOIN LATERAL (
          SELECT u.id, u.nome, u.email
          FROM usuarios u
          WHERE u.tenant_id = t.id AND u.tipo = 'admin' AND u.ativo = TRUE
          ORDER BY u.id ASC
          LIMIT 1
        ) adm ON TRUE
        ORDER BY t.ativo DESC, t.id ASC`,
        {
          replacements: { inicioMes, fimExclusivo },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json(tenants);
    } catch (error) {
      console.error('Erro ao listar espaços da plataforma:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao listar espaços cadastrados.' });
    }
  }

  async criarTenant(req: Request, res: Response): Promise<Response> {
    const {
      nome_espaco,
      slug,
      tipo = 'autonomo',
      admin_nome,
      admin_email,
      admin_senha,
    } = req.body || {};

    if (!nome_espaco?.trim() || !admin_nome?.trim() || !admin_email?.trim()) {
      return res.status(400).json({
        message:
          'Informe nome do espaço, nome do administrador e e-mail de acesso.',
      });
    }

    if (tipo !== 'autonomo' && tipo !== 'clinica') {
      return res.status(400).json({
        message: "O tipo de atuação deve ser 'autonomo' ou 'clinica'.",
      });
    }

    const slugLimpo = sanitizarSlug(slug || nome_espaco);
    if (slugLimpo.length < 3 || slugLimpo.length > 60) {
      return res.status(400).json({
        message:
          'O link personalizado (slug) deve ter entre 3 e 60 caracteres (letras, números e hífen).',
      });
    }

    if (SLUGS_RESERVADOS.has(slugLimpo)) {
      return res.status(400).json({
        message: 'Este link é reservado pelo sistema. Escolha outro nome.',
      });
    }

    const senhaInformada =
      typeof admin_senha === 'string' ? admin_senha.trim() : '';
    if (senhaInformada && senhaInformada.length < 6) {
      return res.status(400).json({
        message: 'A senha inicial deve ter pelo menos 6 caracteres.',
      });
    }

    const senhaGerada = senhaInformada
      ? null
      : crypto.randomBytes(5).toString('hex');
    const senhaFinal = senhaInformada || senhaGerada!;
    const emailNormalizado = String(admin_email).trim().toLowerCase();

    const transaction = await sequelize.transaction();
    try {
      const slugExistente = await Tenant.findOne({
        where: { slug: slugLimpo },
        transaction,
      });
      if (slugExistente) {
        await transaction.rollback();
        return res.status(409).json({
          message: 'Já existe um espaço usando este link personalizado.',
        });
      }

      const tenant = await Tenant.create(
        {
          nome: String(nome_espaco).trim(),
          slug: slugLimpo,
          tipo,
          ativo: true,
        },
        { transaction }
      );

      await ConfiguracaoClinica.create(
        {
          tenant_id: tenant.id,
          nome_clinica: String(nome_espaco).trim(),
          modelo_cobranca: 'mensal',
          momento_cobranca: 'pos_sessao',
          cobrar_falta: false,
          antecedencia_minima_minutos: 120,
          chave_pix: null,
          mensagem_fechamento: MENSAGEM_FECHAMENTO_PADRAO,
        },
        { transaction }
      );

      const perfilAdmin = await PerfilUsuario.findOne({
        where: { nome: 'admin' },
        transaction,
      });

      const senhaHash = await bcrypt.hash(senhaFinal, 10);

      const admin = await Usuario.create(
        {
          tenant_id: tenant.id,
          nome: String(admin_nome).trim(),
          email: emailNormalizado,
          senha_hash: senhaHash,
          tipo: 'admin',
          perfil_usuario_id: perfilAdmin ? perfilAdmin.id : null,
          precisa_trocar_senha: true,
          ativo: true,
        },
        { transaction }
      );

      await transaction.commit();

      await registrarAuditoria(
        req,
        'criar_tenant',
        'tenant',
        tenant.id,
        tenant.id,
        {
          nome: tenant.nome,
          slug: tenant.slug,
          tipo: tenant.tipo,
          admin_email: admin.email,
        }
      );

      return res.status(201).json({
        message: 'Novo espaço criado com sucesso.',
        senha_temporaria: senhaGerada,
        tenant: {
          id: tenant.id,
          nome: tenant.nome,
          slug: tenant.slug,
          tipo: tenant.tipo,
          ativo: tenant.ativo,
          admin_id: admin.id,
          admin_nome: admin.nome,
          admin_email: admin.email,
        },
      });
    } catch (error) {
      await transaction.rollback();
      if (error instanceof UniqueConstraintError) {
        return res.status(409).json({
          message: 'Slug ou e-mail já está em uso.',
        });
      }
      console.error('Erro ao criar novo espaço (tenant):', error);
      return res
        .status(500)
        .json({ message: 'Erro ao criar novo espaço na plataforma.' });
    }
  }

  async alterarStatusTenant(req: Request, res: Response): Promise<Response> {
    const tenantIdAlvo = Number(req.params.id);
    const { ativo } = req.body || {};

    if (!Number.isInteger(tenantIdAlvo) || tenantIdAlvo <= 0) {
      return res.status(400).json({ message: 'ID de espaço inválido.' });
    }

    if (typeof ativo !== 'boolean') {
      return res
        .status(400)
        .json({ message: 'Informe o novo status (ativo: true ou false).' });
    }

    if (!ativo && tenantIdAlvo === req.usuario?.tenant_id) {
      return res.status(409).json({
        message:
          'Não é possível suspender o espaço base vinculado à sua conta de superadmin.',
      });
    }

    try {
      const tenant = await Tenant.findByPk(tenantIdAlvo);
      if (!tenant) {
        return res.status(404).json({ message: 'Espaço não encontrado.' });
      }

      await tenant.update({ ativo });

      await registrarAuditoria(
        req,
        ativo ? 'ativar_tenant' : 'suspender_tenant',
        'tenant',
        tenant.id,
        tenant.id,
        { nome: tenant.nome, slug: tenant.slug, ativo }
      );

      return res.status(200).json({
        message: ativo
          ? `Espaço "${tenant.nome}" reativado com sucesso.`
          : `Espaço "${tenant.nome}" suspenso com sucesso.`,
        tenant: {
          id: tenant.id,
          nome: tenant.nome,
          slug: tenant.slug,
          ativo: tenant.ativo,
        },
      });
    } catch (error) {
      console.error('Erro ao alterar status do espaço:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao alterar status do espaço.' });
    }
  }

  async resetarSenhaAdminTenant(
    req: Request,
    res: Response
  ): Promise<Response> {
    const tenantIdAlvo = Number(req.params.id);
    if (!Number.isInteger(tenantIdAlvo) || tenantIdAlvo <= 0) {
      return res.status(400).json({ message: 'ID de espaço inválido.' });
    }

    try {
      const tenant = await Tenant.findByPk(tenantIdAlvo);
      if (!tenant) {
        return res.status(404).json({ message: 'Espaço não encontrado.' });
      }

      const admin = await Usuario.findOne({
        where: { tenant_id: tenant.id, tipo: 'admin', ativo: true },
        order: [['id', 'ASC']],
      });

      if (!admin) {
        return res.status(404).json({
          message: 'Nenhum administrador ativo encontrado para este espaço.',
        });
      }

      const senhaTemporaria = crypto.randomBytes(5).toString('hex');
      const senhaHash = await bcrypt.hash(senhaTemporaria, 10);
      await admin.update({
        senha_hash: senhaHash,
        precisa_trocar_senha: true,
      });

      await registrarAuditoria(
        req,
        'reset_senha_admin',
        'usuario',
        admin.id,
        tenant.id,
        { tenant_slug: tenant.slug, admin_email: admin.email }
      );

      return res.status(200).json({
        message: 'Nova senha temporária gerada para o administrador do espaço.',
        tenant_nome: tenant.nome,
        tenant_slug: tenant.slug,
        admin_nome: admin.nome,
        admin_email: admin.email,
        senha_temporaria: senhaTemporaria,
      });
    } catch (error) {
      console.error('Erro ao redefinir senha do admin do espaço:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao gerar nova senha temporária.' });
    }
  }

  async listarAuditoria(_req: Request, res: Response): Promise<Response> {
    try {
      const logs = await sequelize.query(
        `SELECT
          l.id,
          l.acao,
          l.entidade,
          l.entidade_id,
          l.detalhes,
          l.ip,
          l.criado_em,
          u.nome AS ator_nome,
          u.email AS ator_email,
          t.nome AS tenant_nome,
          t.slug AS tenant_slug
        FROM logs_auditoria l
        LEFT JOIN usuarios u ON u.id = l.ator_usuario_id
        LEFT JOIN tenants t ON t.id = l.tenant_id_alvo
        ORDER BY l.criado_em DESC
        LIMIT 50`,
        { type: QueryTypes.SELECT }
      );

      return res.status(200).json(logs);
    } catch (error) {
      console.error('Erro ao listar logs de auditoria:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao listar logs de auditoria.' });
    }
  }
}

export default new SuperAdminController();
