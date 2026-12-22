import crypto from 'node:crypto';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { Op, UniqueConstraintError } from 'sequelize';
import { authConfig, TokenPayload } from '../config/auth';
import { PerfilUsuario, Tenant, Usuario } from '../models';

async function resolverTenant(slugBruto?: unknown): Promise<Tenant | null> {
  const slug =
    typeof slugBruto === 'string' && slugBruto.trim()
      ? slugBruto.trim().toLowerCase()
      : null;

  if (slug) {
    return Tenant.findOne({ where: { slug, ativo: true } });
  }

  const padrao = await Tenant.findOne({
    where: { slug: 'padrao', ativo: true },
  });
  if (padrao) return padrao;

  return Tenant.findOne({
    where: { ativo: true },
    order: [['id', 'ASC']],
  });
}

class AuthController {
  async cadastro(req: Request, res: Response): Promise<Response> {
    const { nome, email, senha, tenant_slug } = req.body || {};

    const senhaLimpa =
      typeof senha === 'string' ? senha.trim() : String(senha || '').trim();

    if (!nome?.trim() || !email?.trim() || !senhaLimpa) {
      return res
        .status(400)
        .json({ message: 'Nome, e-mail e senha são obrigatórios.' });
    }

    const emailNormalizadoCheck = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizadoCheck)) {
      return res
        .status(400)
        .json({ message: 'Informe um endereço de e-mail válido.' });
    }

    if (senhaLimpa.length < 6) {
      return res
        .status(400)
        .json({ message: 'A senha deve ter pelo menos 6 caracteres.' });
    }

    try {
      const slugInformado = tenant_slug || req.headers['x-tenant-slug'];
      const tenant = await resolverTenant(slugInformado);

      if (!tenant) {
        return res.status(404).json({
          message: 'Agenda profissional não encontrada ou inativa.',
        });
      }

      const emailNormalizado = String(email).trim().toLowerCase();
      const senhaHash = await bcrypt.hash(senhaLimpa, 10);

      const perfilCliente = await PerfilUsuario.findOne({
        where: { nome: 'cliente' },
      });

      const usuario = await Usuario.create({
        tenant_id: tenant.id,
        nome: String(nome).trim(),
        email: emailNormalizado,
        senha_hash: senhaHash,
        tipo: 'cliente',
        perfil_usuario_id: perfilCliente ? perfilCliente.id : null,
        ativo: true,
      });

      return res.status(201).json({
        message: 'Usuário cadastrado com sucesso.',
        id: usuario.id,
        tenant_id: tenant.id,
        tenant_slug: tenant.slug,
        nome: usuario.nome,
        email: usuario.email,
        tipo: usuario.tipo,
        perfil: 'cliente',
        perfil_usuario_id: usuario.perfil_usuario_id,
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        return res
          .status(409)
          .json({ message: 'Este e-mail já está cadastrado.' });
      }
      console.error('Erro ao cadastrar usuário:', error);
      return res.status(500).json({ message: 'Erro ao cadastrar usuário.' });
    }
  }

  async login(req: Request, res: Response): Promise<Response> {
    const { email, senha, tenant_slug } = req.body || {};

    if (!email?.trim() || !senha) {
      return res
        .status(400)
        .json({ message: 'E-mail e senha são obrigatórios.' });
    }

    try {
      const emailNormalizado = String(email).trim().toLowerCase();
      const slugInformado =
        typeof (tenant_slug || req.headers['x-tenant-slug']) === 'string'
          ? String(tenant_slug || req.headers['x-tenant-slug'])
              .trim()
              .toLowerCase()
          : '';

      let usuario: Usuario | null = null;

      if (slugInformado) {
        const tenant = await Tenant.findOne({
          where: { slug: slugInformado, ativo: true },
        });
        if (!tenant) {
          return res.status(404).json({
            message: 'Agenda profissional não encontrada ou inativa.',
          });
        }

        usuario = await Usuario.findOne({
          where: {
            email: emailNormalizado,
            tenant_id: tenant.id,
            ativo: true,
          },
          include: [
            { model: PerfilUsuario, as: 'perfilUsuario', required: false },
            { model: Tenant, as: 'tenant', required: true },
          ],
        });
      } else {
        const candidatos = await Usuario.findAll({
          where: { email: emailNormalizado, ativo: true },
          include: [
            { model: PerfilUsuario, as: 'perfilUsuario', required: false },
            {
              model: Tenant,
              as: 'tenant',
              where: { ativo: true },
              required: true,
            },
          ],
          order: [['tenant_id', 'ASC']],
        });

        if (candidatos.length === 1) {
          usuario = candidatos[0];
        } else if (candidatos.length > 1) {
          // Prioriza superadmin ou tenant padrão; caso contrário exige o link específico do espaço
          usuario =
            candidatos.find((u) => u.tipo === 'superadmin') ||
            candidatos.find((u) => u.tenant?.slug === 'padrao') ||
            null;
          if (!usuario) {
            return res.status(409).json({
              message:
                'Este e-mail possui acesso em mais de uma agenda. Acesse pelo link específico do profissional ou clínica.',
            });
          }
        }
      }

      if (!usuario || !usuario.tenant) {
        return res
          .status(401)
          .json({ message: 'E-mail ou senha incorretos.' });
      }

      const senhaBruta = String(senha);
      const senhaLimpa = senhaBruta.trim();

      let senhaValida = await bcrypt.compare(senhaLimpa, usuario.senha_hash);
      if (!senhaValida && senhaLimpa !== senhaBruta) {
        senhaValida = await bcrypt.compare(senhaBruta, usuario.senha_hash);
      }
      if (!senhaValida) {
        return res
          .status(401)
          .json({ message: 'E-mail ou senha incorretos.' });
      }

      const perfilNome = usuario.perfilUsuario?.nome || usuario.tipo;
      const perfilUsuarioId =
        usuario.perfil_usuario_id ??
        (perfilNome === 'superadmin' ? 3 : perfilNome === 'admin' ? 1 : 2);

      const payload: TokenPayload = {
        id: usuario.id,
        tenant_id: usuario.tenant.id,
        tenant_slug: usuario.tenant.slug,
        tenant_tipo: usuario.tenant.tipo,
        email: usuario.email,
        nome: usuario.nome,
        perfil: perfilNome,
        perfil_usuario_id: perfilUsuarioId,
        tipo: usuario.tipo,
        precisa_trocar_senha: Boolean(usuario.precisa_trocar_senha),
      };

      const token = jwt.sign(payload, authConfig.secret, {
        expiresIn: authConfig.expiresIn,
      });

      return res.status(200).json({
        message: 'Login realizado com sucesso.',
        token,
        usuario: {
          id: usuario.id,
          tenant_id: usuario.tenant.id,
          tenant_slug: usuario.tenant.slug,
          tenant_nome: usuario.tenant.nome,
          tenant_tipo: usuario.tenant.tipo,
          nome: usuario.nome,
          email: usuario.email,
          tipo: usuario.tipo,
          perfil: perfilNome,
          perfil_usuario_id: perfilUsuarioId,
          precisa_trocar_senha: Boolean(usuario.precisa_trocar_senha),
        },
      });
    } catch (error) {
      console.error('Erro ao fazer login:', error);
      return res
        .status(500)
        .json({ message: 'Erro interno ao fazer login.' });
    }
  }

  async me(req: Request, res: Response): Promise<Response> {
    if (!req.usuario) {
      return res.status(401).json({ message: 'Usuário não autenticado.' });
    }

    try {
      const usuario = await Usuario.findOne({
        where: {
          id: req.usuario.id,
          tenant_id: req.usuario.tenant_id,
          ativo: true,
        },
        attributes: [
          'id',
          'tenant_id',
          'nome',
          'email',
          'tipo',
          'perfil_usuario_id',
          'telefone',
          'precisa_trocar_senha',
        ],
        include: [
          {
            model: Tenant,
            as: 'tenant',
            attributes: ['id', 'nome', 'slug', 'tipo'],
            where: { ativo: true },
            required: true,
          },
        ],
      });

      if (!usuario) {
        return res.status(404).json({ message: 'Usuário não encontrado.' });
      }

      const plain = usuario.get({ plain: true }) as any;

      return res.status(200).json({
        message: 'Usuário autenticado.',
        usuario: {
          id: plain.id,
          tenant_id: plain.tenant_id,
          tenant_slug: plain.tenant?.slug,
          tenant_nome: plain.tenant?.nome,
          tenant_tipo: plain.tenant?.tipo,
          nome: plain.nome,
          email: plain.email,
          tipo: plain.tipo,
          perfil_usuario_id: plain.perfil_usuario_id,
          telefone: plain.telefone,
          precisa_trocar_senha: Boolean(plain.precisa_trocar_senha),
        },
      });
    } catch (error) {
      console.error('Erro ao buscar usuário autenticado:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao carregar dados do usuário.' });
    }
  }

  async atualizarMe(req: Request, res: Response): Promise<Response> {
    if (!req.usuario) {
      return res.status(401).json({ message: 'Usuário não autenticado.' });
    }

    const { nome, email, telefone, senha_atual, nova_senha } = req.body || {};

    const nomeLimpo = typeof nome === 'string' ? nome.trim() : '';
    const emailLimpo =
      typeof email === 'string' ? email.trim().toLowerCase() : '';
    const telefoneLimpo =
      telefone !== undefined ? String(telefone || '').trim() || null : undefined;
    const senhaAtualLimpa =
      typeof senha_atual === 'string' ? senha_atual.trim() : '';
    const novaSenhaLimpa =
      typeof nova_senha === 'string' ? nova_senha.trim() : '';

    if (!nomeLimpo || !emailLimpo) {
      return res
        .status(400)
        .json({ message: 'Nome e e-mail são obrigatórios.' });
    }

    if (novaSenhaLimpa && novaSenhaLimpa.length < 6) {
      return res
        .status(400)
        .json({ message: 'A nova senha deve ter pelo menos 6 caracteres.' });
    }

    if (novaSenhaLimpa && !senhaAtualLimpa) {
      return res.status(400).json({
        message: 'Informe sua senha atual para definir uma nova senha.',
      });
    }

    try {
      const usuario = await Usuario.findOne({
        where: {
          id: req.usuario.id,
          tenant_id: req.usuario.tenant_id,
          ativo: true,
        },
        include: [
          { model: PerfilUsuario, as: 'perfilUsuario', required: false },
          {
            model: Tenant,
            as: 'tenant',
            where: { ativo: true },
            required: true,
          },
        ],
      });

      if (!usuario || !usuario.tenant) {
        return res.status(404).json({ message: 'Usuário não encontrado.' });
      }

      const dadosAtualizacao: {
        nome: string;
        email: string;
        telefone?: string | null;
        senha_hash?: string;
        precisa_trocar_senha?: boolean;
      } = {
        nome: nomeLimpo,
        email: emailLimpo,
      };

      if (telefoneLimpo !== undefined) {
        dadosAtualizacao.telefone = telefoneLimpo;
      }

      if (usuario.precisa_trocar_senha && !novaSenhaLimpa) {
        return res.status(400).json({
          message:
            'Esta é uma senha temporária. Defina uma nova senha pessoal para continuar.',
        });
      }

      if (novaSenhaLimpa) {
        if (usuario.precisa_trocar_senha && novaSenhaLimpa === senhaAtualLimpa) {
          return res.status(400).json({
            message: 'A nova senha deve ser diferente da senha temporária.',
          });
        }
        const senhaValida = await bcrypt.compare(
          senhaAtualLimpa,
          usuario.senha_hash
        );
        if (!senhaValida) {
          return res
            .status(400)
            .json({ message: 'A senha atual informada está incorreta.' });
        }
        dadosAtualizacao.senha_hash = await bcrypt.hash(novaSenhaLimpa, 10);
        dadosAtualizacao.precisa_trocar_senha = false;
      }

      await usuario.update(dadosAtualizacao);

      const perfilNome = usuario.perfilUsuario?.nome || usuario.tipo;
      const perfilUsuarioId =
        usuario.perfil_usuario_id ??
        (perfilNome === 'superadmin' ? 3 : perfilNome === 'admin' ? 1 : 2);

      const novoPayload: TokenPayload = {
        id: usuario.id,
        tenant_id: usuario.tenant.id,
        tenant_slug: usuario.tenant.slug,
        tenant_tipo: usuario.tenant.tipo,
        email: usuario.email,
        nome: usuario.nome,
        perfil: perfilNome,
        perfil_usuario_id: perfilUsuarioId,
        tipo: usuario.tipo,
        precisa_trocar_senha: Boolean(usuario.precisa_trocar_senha),
      };

      const novoToken = jwt.sign(novoPayload, authConfig.secret, {
        expiresIn: authConfig.expiresIn,
      });

      return res.status(200).json({
        message: novaSenhaLimpa
          ? 'Perfil e senha atualizados com sucesso.'
          : 'Dados da conta atualizados com sucesso.',
        token: novoToken,
        usuario: {
          id: usuario.id,
          tenant_id: usuario.tenant.id,
          tenant_slug: usuario.tenant.slug,
          tenant_nome: usuario.tenant.nome,
          tenant_tipo: usuario.tenant.tipo,
          nome: usuario.nome,
          email: usuario.email,
          telefone: usuario.telefone,
          tipo: usuario.tipo,
          perfil: perfilNome,
          perfil_usuario_id: perfilUsuarioId,
          precisa_trocar_senha: Boolean(usuario.precisa_trocar_senha),
        },
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        return res.status(409).json({
          message: 'Este e-mail já está em uso por outro usuário desta agenda.',
        });
      }
      console.error('Erro ao atualizar perfil do usuário:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao atualizar dados da conta.' });
    }
  }

  async obterEspacoPublico(req: Request, res: Response): Promise<Response> {
    const slug = String(req.params.slug || '')
      .trim()
      .toLowerCase();

    if (!slug) {
      return res.status(400).json({ message: 'Informe o identificador da agenda.' });
    }

    try {
      const tenant = await Tenant.findOne({
        where: { slug, ativo: true },
        attributes: ['slug', 'nome', 'tipo'],
      });

      if (!tenant) {
        return res
          .status(404)
          .json({ message: 'Agenda profissional não encontrada ou inativa.' });
      }

      return res.status(200).json(tenant.get({ plain: true }));
    } catch (error) {
      console.error('Erro ao consultar agenda pública:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao consultar dados da agenda.' });
    }
  }

  async loginGoogle(req: Request, res: Response): Promise<Response> {
    const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!googleClientId) {
      return res.status(503).json({
        message: 'Login com Google ainda não está configurado neste ambiente.',
      });
    }

    const { credential, access_token, tenant_slug } = req.body || {};
    const temCredential =
      typeof credential === 'string' && credential.trim().length > 0;
    const temAccessToken =
      typeof access_token === 'string' && access_token.trim().length > 0;

    if (!temCredential && !temAccessToken) {
      return res
        .status(400)
        .json({ message: 'Token de autenticação do Google não fornecido.' });
    }

    try {
      let googleSub = '';
      let emailNormalizado = '';
      let nomeGoogle = '';

      if (temCredential) {
        const client = new OAuth2Client(googleClientId);
        const ticket = await client.verifyIdToken({
          idToken: credential.trim(),
          audience: googleClientId,
        });

        const googlePayload = ticket.getPayload();
        if (
          !googlePayload ||
          !googlePayload.sub ||
          !googlePayload.email ||
          !googlePayload.email_verified
        ) {
          return res.status(401).json({
            message:
              'Não foi possível validar sua conta Google (e-mail não verificado).',
          });
        }

        googleSub = String(googlePayload.sub).trim();
        emailNormalizado = String(googlePayload.email).trim().toLowerCase();
        nomeGoogle =
          String(googlePayload.name || '').trim() ||
          emailNormalizado.split('@')[0];
      } else {
        const tokenLimpo = access_token.trim();
        const infoRes = await fetch(
          `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(tokenLimpo)}`
        );
        if (!infoRes.ok) {
          return res.status(401).json({
            message: 'Token do Google inválido ou expirado. Tente novamente.',
          });
        }

        const tokenInfo = (await infoRes.json()) as {
          aud?: string;
          azp?: string;
        };
        if (
          tokenInfo.aud !== googleClientId &&
          tokenInfo.azp !== googleClientId
        ) {
          return res.status(401).json({
            message: 'Token do Google não pertence a este aplicativo.',
          });
        }

        const userRes = await fetch(
          'https://www.googleapis.com/oauth2/v3/userinfo',
          {
            headers: { Authorization: `Bearer ${tokenLimpo}` },
          }
        );
        if (!userRes.ok) {
          return res.status(401).json({
            message: 'Não foi possível obter os dados da sua conta Google.',
          });
        }

        const userInfo = (await userRes.json()) as {
          sub?: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
        };

        if (!userInfo.sub || !userInfo.email || !userInfo.email_verified) {
          return res.status(401).json({
            message:
              'Não foi possível validar sua conta Google (e-mail não verificado).',
          });
        }

        googleSub = String(userInfo.sub).trim();
        emailNormalizado = String(userInfo.email).trim().toLowerCase();
        nomeGoogle =
          String(userInfo.name || '').trim() || emailNormalizado.split('@')[0];
      }

      const slugInformado =
        typeof (tenant_slug || req.headers['x-tenant-slug']) === 'string'
          ? String(tenant_slug || req.headers['x-tenant-slug'])
              .trim()
              .toLowerCase()
          : '';

      let usuario: Usuario | null = null;

      if (slugInformado) {
        const tenant = await Tenant.findOne({
          where: { slug: slugInformado, ativo: true },
        });
        if (!tenant) {
          return res.status(404).json({
            message: 'Agenda profissional não encontrada ou inativa.',
          });
        }

        usuario = await Usuario.findOne({
          where: {
            tenant_id: tenant.id,
            ativo: true,
            [Op.or]: [{ google_sub: googleSub }, { email: emailNormalizado }],
          },
          include: [
            { model: PerfilUsuario, as: 'perfilUsuario', required: false },
            { model: Tenant, as: 'tenant', required: true },
          ],
        });
      } else {
        const candidatos = await Usuario.findAll({
          where: {
            ativo: true,
            [Op.or]: [{ google_sub: googleSub }, { email: emailNormalizado }],
          },
          include: [
            { model: PerfilUsuario, as: 'perfilUsuario', required: false },
            {
              model: Tenant,
              as: 'tenant',
              where: { ativo: true },
              required: true,
            },
          ],
          order: [['tenant_id', 'ASC']],
        });

        if (candidatos.length === 1) {
          usuario = candidatos[0];
        } else if (candidatos.length > 1) {
          usuario =
            candidatos.find((u) => u.tipo === 'superadmin') ||
            candidatos.find((u) => u.tipo === 'admin') ||
            candidatos.find((u) => u.tenant?.slug === 'padrao') ||
            null;
          if (!usuario) {
            return res.status(409).json({
              message:
                'Este e-mail possui acesso em mais de uma agenda. Acesse pelo link específico do profissional ou clínica.',
            });
          }
        }
      }

      if (usuario && usuario.tenant) {
        const updatesGoogle: {
          google_sub?: string;
          precisa_trocar_senha?: boolean;
        } = {};
        if (!usuario.google_sub) updatesGoogle.google_sub = googleSub;
        if (usuario.precisa_trocar_senha) {
          updatesGoogle.precisa_trocar_senha = false;
        }
        if (Object.keys(updatesGoogle).length > 0) {
          await usuario.update(updatesGoogle);
        }
      } else {
        const tenantDestino = await resolverTenant(slugInformado);
        if (!tenantDestino) {
          return res.status(404).json({
            message: 'Agenda profissional não encontrada ou inativa.',
          });
        }

        // Verifica se existe usuário inativo/arquivado com o mesmo e-mail neste espaço
        const inativo = await Usuario.findOne({
          where: {
            tenant_id: tenantDestino.id,
            email: emailNormalizado,
            ativo: false,
          },
        });
        if (inativo) {
          return res.status(403).json({
            message:
              'Esta conta está inativa neste espaço. Entre em contato com o profissional.',
          });
        }

        const perfilCliente = await PerfilUsuario.findOne({
          where: { nome: 'cliente' },
        });
        const senhaAleatoria = crypto.randomBytes(24).toString('hex');
        const senhaHash = await bcrypt.hash(senhaAleatoria, 10);

        const criado = await Usuario.create({
          tenant_id: tenantDestino.id,
          nome: nomeGoogle.slice(0, 150),
          email: emailNormalizado,
          senha_hash: senhaHash,
          tipo: 'cliente',
          perfil_usuario_id: perfilCliente ? perfilCliente.id : null,
          google_sub: googleSub,
          ativo: true,
        });

        usuario = await Usuario.findByPk(criado.id, {
          include: [
            { model: PerfilUsuario, as: 'perfilUsuario', required: false },
            { model: Tenant, as: 'tenant', required: true },
          ],
        });
      }

      if (!usuario || !usuario.tenant) {
        return res
          .status(401)
          .json({ message: 'Não foi possível concluir o login com Google.' });
      }

      const perfilNome = usuario.perfilUsuario?.nome || usuario.tipo;
      const perfilUsuarioId =
        usuario.perfil_usuario_id ??
        (perfilNome === 'superadmin' ? 3 : perfilNome === 'admin' ? 1 : 2);

      const payload: TokenPayload = {
        id: usuario.id,
        tenant_id: usuario.tenant.id,
        tenant_slug: usuario.tenant.slug,
        tenant_tipo: usuario.tenant.tipo,
        email: usuario.email,
        nome: usuario.nome,
        perfil: perfilNome,
        perfil_usuario_id: perfilUsuarioId,
        tipo: usuario.tipo,
      };

      const token = jwt.sign(payload, authConfig.secret, {
        expiresIn: authConfig.expiresIn,
      });

      return res.status(200).json({
        token,
        usuario: {
          id: usuario.id,
          tenant_id: usuario.tenant.id,
          tenant_slug: usuario.tenant.slug,
          tenant_nome: usuario.tenant.nome,
          tenant_tipo: usuario.tenant.tipo,
          nome: usuario.nome,
          email: usuario.email,
          telefone: usuario.telefone,
          tipo: usuario.tipo,
          perfil: perfilNome,
          perfil_usuario_id: perfilUsuarioId,
        },
      });
    } catch (error) {
      console.error('Erro ao autenticar com Google:', error);
      return res.status(401).json({
        message: 'Token do Google inválido ou expirado. Tente novamente.',
      });
    }
  }
}

export default new AuthController();
