import jwt from 'jsonwebtoken';

// Verifica se o usuário enviou um token válido
export function verificarLogin(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ erro: 'Token não fornecido. Faça login.' });
  }

  // O formato padrão é "Bearer <token>"
  const [, token] = authHeader.split(' ');

  try {
    const dadosUsuario = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = dadosUsuario; // Salva { id, nome, tipo } para as próximas funções usarem
    return next();
  } catch {
    return res.status(401).json({ erro: 'Token inválido ou expirado.' });
  }
}

// Verifica se o usuário logado tem permissão de Admin
export function apenasAdmin(req, res, next) {
  if (req.usuario.tipo !== 'admin') {
    return res.status(403).json({ erro: 'Acesso restrito ao administrador.' });
  }
  return next();
}