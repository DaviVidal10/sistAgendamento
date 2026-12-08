import dns from 'node:dns';
import pg from 'pg';
import dotenv from 'dotenv';

dns.setDefaultResultOrder('ipv4first');
dotenv.config();

const { Pool } = pg;
const usarSSL =
  process.env.DATABASE_URL?.includes('supabase') ||
  process.env.DATABASE_URL?.includes('sslmode=require') ||
  process.env.DATABASE_SSL === 'true';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: usarSSL ? { rejectUnauthorized: false } : false,
});