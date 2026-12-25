import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { z } from 'zod';
import { buildDatabaseUrl } from '../lib/database-url';

loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });
loadEnv({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });

const booleanFromString = z
  .string()
  .optional()
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3003),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.string().default('info'),
  APP_URL: z.string().url().default('http://localhost:5176'),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:3003'),

  PLATFORM_URL: z.string().url().default('http://localhost:5174'),
  CATALOG_URL: z.string().url().default('http://localhost:3002'),
  WALLET_URL: z.string().url().default('https://wallet.aytencargo.com'),
  RESTAURANT_URL: z.string().url().default('https://restaurante.aytencargo.com'),
  DELIVERY_ADMIN_EMAILS: z.string().default(''),
  CATALOG_INTERNAL_TOKEN: z
    .string()
    .min(16)
    .default('dev-catalogo-internal-token-change-me'),

  OIDC_ISSUER: z
    .string()
    .url()
    .default('https://auth.aytencargo.com/realms/aytencargo'),
  OIDC_CLIENT_ID: z.string().default('store'),
  OIDC_CLIENT_SECRET: z.string().default('dev-store-secret-change-me'),
  OIDC_REDIRECT_URI: z.string().url().optional(),
  OIDC_SCOPES: z.string().default('openid profile email offline_access'),

  DATABASE_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().positive().max(65535).default(5438),
  DB_NAME: z.string().min(1).default('aytencargo_store'),
  DB_USER: z.string().min(1).default('aytencargo'),
  DB_PASSWORD: z.string().min(1).default('aytencargo'),

  COOKIE_SECURE: booleanFromString,
  TRUST_PROXY: booleanFromString,
  MIGRATIONS_DIR: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Configuración inválida:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const databaseUrl =
  parsed.data.DATABASE_URL ??
  buildDatabaseUrl({
    host: parsed.data.DB_HOST,
    port: parsed.data.DB_PORT,
    name: parsed.data.DB_NAME,
    user: parsed.data.DB_USER,
    password: parsed.data.DB_PASSWORD,
  });

export const env = {
  ...parsed.data,
  DATABASE_URL: databaseUrl,
  CATALOG_URL: parsed.data.CATALOG_URL.replace(/\/+$/, ''),
  PLATFORM_URL: parsed.data.PLATFORM_URL.replace(/\/+$/, ''),
  WALLET_URL: parsed.data.WALLET_URL.replace(/\/+$/, ''),
  RESTAURANT_URL: parsed.data.RESTAURANT_URL.replace(/\/+$/, ''),
  deliveryAdminEmails: parsed.data.DELIVERY_ADMIN_EMAILS.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean),
  OIDC_REDIRECT_URI:
    parsed.data.OIDC_REDIRECT_URI ??
    `${parsed.data.APP_URL.replace(/\/$/, '')}/api/auth/callback`,
};

export type Env = typeof env;
