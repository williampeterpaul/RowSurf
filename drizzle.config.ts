import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/shared/entities/*.ts',
  out: './src/core/database/migrations'
});
