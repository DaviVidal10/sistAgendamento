import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UniqueConstraintError } from 'sequelize';
import { authConfig, TokenPayload } from '../config/auth';
import { PerfilUsuario, Usuario } from '../models';

class AuthController {
  async cadastro(req: Request, res: Response): Promise<Response> {
    const { nome, email, senha } = req.body || {};

    const senhaLimpa = typeof senha === 'string' ? senha.trim() : String(senha || '').trim();

    if (!nome?.trim() || !email?.trim() || !senhaLimpa) {
      return res
        .status(400)
        .json({ message: 'Nome, e-mail e senha são obrigatórios.' });
    }

    try {
      const emailNormalizado = String(email).trim().toLowerCase();
      const senhaHash = await bcrypt.hash(senhaLimpa, 10);

      const perfilCliente = await PerfilUsuario.findOne({
        where: { nome: 'cliente' },
      });

      const usuario = await Usuario.create({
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
    const { email, senha } = req.body || {};

    if (!email?.trim() || !senha) {
      return res
        .status(400)
        .json({ message: 'E-mail e senha são obrigatórios.' });
    }

    try {
      const emailNormalizado = String(email).trim().toLowerCase();

      const usuario = await Usuario.findOne({
        where: { email: emailNormalizado, ativo: true },
        include: [
          {
            model: PerfilUsuario,
            as: 'perfilUsuario',
            required: false,
          },
        ],
      });

      if (!usuario) {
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
        usuario.perfil_usuario_id ?? (perfilNome === 'admin' ? 1 : 2);

      const payload: TokenPayload = {
        id: usuario.id,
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
        message: 'Login realizado com sucesso.',
        token,
        usuario: {
          id: usuario.id,
          nome: usuario.nome,
          email: usuario.email,
          tipo: usuario.tipo,
          perfil: perfilNome,
          perfil_usuario_id: perfilUsuarioId,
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
        where: { id: req.usuario.id, ativo: true },
        attributes: [
          'id',
          'nome',
          'email',
          'tipo',
          'perfil_usuario_id',
          'telefone',
        ],
      });

      if (!usuario) {
        return res.status(404).json({ message: 'Usuário não encontrado.' });
      }

      return res.status(200).json({
        message: 'Usuário autenticado.',
        usuario,
      });
    } catch (error) {
      console.error('Erro ao buscar usuário autenticado:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao carregar dados do usuário.' });
    }
  }
}

export default new AuthController();