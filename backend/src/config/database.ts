import dns from 'node:dns';
import dotenv from 'dotenv';
import { Sequelize } from 'sequelize';

dns.setDefaultResultOrder('ipv4first');
dotenv.config();

const databaseUrl = process.env.DATABASE_URL || '';

const usarSSL =
  databaseUrl.includes('supabase') ||
  databaseUrl.includes('sslmode=require') ||
  process.env.DATABASE_SSL === 'true';

const sequelize = new Sequelize(databaseUrl, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: usarSSL
    ? {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      }
    : {},
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

export default sequelize;