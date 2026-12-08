import bcrypt from 'bcryptjs';
import { pool } from './src/db.js';

async function criarAdmin() {
  const nome = 'Administrador';
  const email = 'admin@clinica.com'; // Altere para o seu e-mail se preferir
  const senha = 'admin123';          // Altere para a senha que desejar

  try {
    const senhaHash = await bcrypt.hash(senha, 10);
    const res = await pool.query(
      `INSERT INTO usuarios (nome, email, senha_hash, tipo)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO NOTHING
       RETURNING id, nome, email, tipo`,
      [nome, email, senhaHash]
    );

    if (res.rows.length > 0) {
      console.log('Admin criado com sucesso:', res.rows[0]);
    } else {
      console.log('Esse e-mail de Admin já existe no banco.');
    }
  } catch (err) {
    console.error('Erro ao criar admin:', err);
  } finally {
    await pool.end();
  }
}

criarAdmin();