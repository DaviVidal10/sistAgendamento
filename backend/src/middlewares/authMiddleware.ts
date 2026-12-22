import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { authConfig, TokenPayload } from '../config/auth';
import { Usuario } from '../models';

declare global {
  namespace Express {
    interface Request {
      usuario?: TokenPayload;
    }
  }
}

export function verificarLogin(
  req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: 'Token não fornecido. Faça login.' });
  }

  const [, token] = authHeader.split(' ');
  if (!token) {
    return res.status(401).json({ message: 'Token inválido ou malformado.' });
  }

  try {
    const dadosUsuario = jwt.verify(token, authConfig.secret) as TokenPayload;
    if (!Number.isInteger(dadosUsuario.tenant_id) || dadosUsuario.tenant_id <= 0) {
      return res.status(401).json({
        message: 'Sua sessão foi atualizada. Faça login novamente.',
      });
    }
    req.usuario = dadosUsuario;

    const rotaAtual = `${req.baseUrl || ''}${req.path || ''}`;
    const ehRotaPerfil = rotaAtual === '/auth/me';
    if (dadosUsuario.precisa_trocar_senha && !ehRotaPerfil) {
      return res.status(403).json({
        message:
          'Esta é uma senha temporária. Por segurança, defina uma nova senha pessoal para continuar.',
        precisa_trocar_senha: true,
      });
    }

    return next();
  } catch {
    return res.status(401).json({ message: 'Token inválido ou expirado.' });
  }
}

export function apenasAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  const perfil = req.usuario?.perfil || req.usuario?.tipo;
  if (perfil !== 'admin') {
    return res
      .status(403)
      .json({ message: 'Acesso restrito ao administrador.' });
  }

  return next();
}

export async function apenasSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> {
  const perfil = req.usuario?.perfil || req.usuario?.tipo;
  if (perfil !== 'superadmin' || !req.usuario?.id) {
    return res
      .status(403)
      .json({ message: 'Acesso restrito ao administrador da plataforma.' });
  }

  try {
    const usuario = await Usuario.findOne({
      where: {
        id: req.usuario.id,
        tipo: 'superadmin',
        ativo: true,
      },
      attributes: ['id', 'tipo', 'ativo'],
    });

    if (!usuario) {
      return res.status(403).json({
        message: 'Acesso administrativo revogado ou inativo.',
      });
    }

    return next();
  } catch (error) {
    console.error('Erro ao validar superadmin:', error);
    return res
      .status(500)
      .json({ message: 'Erro ao validar permissões administrativas.' });
  }
}
