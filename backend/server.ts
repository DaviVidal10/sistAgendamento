import dotenv from 'dotenv';
import app from './app';
import { sequelize } from './src/models';

dotenv.config();

const PORT = Number(process.env.PORT || 3001);

async function iniciarServidor(): Promise<void> {
  try {
    await sequelize.authenticate();
    console.log('Conexão com Supabase (PostgreSQL) estabelecida com sucesso.');
  } catch (error) {
    console.error('Aviso: não foi possível validar conexão inicial com o banco:', error);
  }

  app.listen(PORT, () => {
    console.log(`Servidor backend rodando na porta ${PORT}`);
  });
}

iniciarServidor();