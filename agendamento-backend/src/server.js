import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool } from './db.js';
import authRoutes from './routes/auth.js';
import agendaRoutes from './routes/agenda.js';

dotenv.config();

const app = express();

const origensPermitidas = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Permite requisições sem Origin (ex.: health check do Render, curl, server-to-server)
      if (!origin) return callback(null, true);
      const origemNormalizada = origin.replace(/\/+$/, '');
      if (origensPermitidas.includes(origemNormalizada)) {
        return callback(null, true);
      }
      return callback(new Error('Origem não permitida pelo CORS.'));
    },
  })
);

app.use(express.json());

app.get('/health', async (req, res) => {
  try {
    const agora = await pool.query('SELECT NOW()');
    res.json({ status: 'online', banco: agora.rows[0].now });
  } catch (err) {
    res.status(500).json({ status: 'erro', detalhe: err.message });
  }
});

app.use('/auth', authRoutes);
app.use('/agenda', agendaRoutes);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});