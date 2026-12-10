const dns = require('node:dns');
require('dotenv').config();

dns.setDefaultResultOrder('ipv4first');

const databaseUrl = process.env.DATABASE_URL || '';
const usarSSL =
  databaseUrl.includes('supabase') ||
  databaseUrl.includes('sslmode=require') ||
  process.env.DATABASE_SSL === 'true';

const baseConfig = {
  use_env_variable: 'DATABASE_URL',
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
};

module.exports = {
  development: baseConfig,
  test: baseConfig,
  production: baseConfig,
};