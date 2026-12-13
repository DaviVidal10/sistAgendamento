import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { authConfig, TokenPayload } from '../config/auth';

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
