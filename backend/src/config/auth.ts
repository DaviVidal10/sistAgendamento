import dotenv from 'dotenv';
import type { SignOptions } from 'jsonwebtoken';
import type { TipoTenant } from '../models/Tenant';

dotenv.config();

export interface TokenPayload {
  id: number;
  tenant_id: number;
  tenant_slug: string;
  tenant_tipo: TipoTenant;
  email: string;
  nome: string;
  perfil: string;
  perfil_usuario_id: number;
  tipo: 'superadmin' | 'admin' | 'cliente';
  precisa_trocar_senha?: boolean;
}

const jwtSecretEnv = (process.env.JWT_SECRET || '').trim();

if (process.env.NODE_ENV === 'production' && jwtSecretEnv.length < 16) {
  throw new Error(
    'JWT_SECRET obrigatório em produção (defina uma chave aleatória com pelo menos 16 caracteres).'
  );
}

export const authConfig = {
  secret: jwtSecretEnv || 'sistagendamento-dev-secret-troque-em-producao',
  expiresIn: (process.env.JWT_EXPIRES_IN || '20m') as SignOptions['expiresIn'],
};
