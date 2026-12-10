import dotenv from 'dotenv';
import type { SignOptions } from 'jsonwebtoken';

dotenv.config();

export interface TokenPayload {
  id: number;
  email: string;
  nome: string;
  perfil: string;
  perfil_usuario_id: number;
  tipo: 'admin' | 'cliente';
}

export const authConfig = {
  secret: process.env.JWT_SECRET || 'sistagendamento-dev-secret-troque-em-producao',
  expiresIn: (process.env.JWT_EXPIRES_IN || '20m') as SignOptions['expiresIn'],
};