import path from 'node:path';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { QueryTypes } from 'sequelize';
import { sequelize } from './src/models';
import routes from './src/routes';

dotenv.config();

const app = express();

const origensPermitidas = (
  process.env.FRONTEND_URL || 'http://localhost:3000,http://localhost:5173'
)
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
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
app.use('/uploads', express.static(path.resolve(__dirname, 'src', 'uploads')));

app.get('/health', async (_req, res) => {
  try {
    const [agora] = await sequelize.query<{ now: string }>('SELECT NOW() AS now', {
      type: QueryTypes.SELECT,
    });
    return res.status(200).json({
      message: 'API operacional.',
      status: 'online',
      banco: agora?.now,
    });
  } catch (error) {
    console.error('Erro no health check:', error);
    return res.status(500).json({
      message: 'Erro ao conectar com o banco de dados.',
      status: 'erro',
    });
  }
});

app.use('/', routes);

export default app;