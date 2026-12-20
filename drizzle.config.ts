import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

loadEnvConfig(process.cwd());
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required to manage the PostgreSQL schema');

export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/db/schema.ts', './src/modules/operations/v3/db/schema.ts', './src/modules/operations/satellite/db/schema.ts'],
  dbCredentials: { url },
});
