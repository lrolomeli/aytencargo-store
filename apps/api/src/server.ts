import { buildApp } from './app';
import { env } from './config/env';
import { pool, waitForDatabase } from './db/client';

async function main(): Promise<void> {
  await waitForDatabase();
  const app = await buildApp();

  await app.listen({ port: env.PORT, host: env.HOST });

  const shutdown = async (signal: string) => {
    app.log.info(`Señal ${signal} recibida, cerrando`);
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('No se pudo iniciar la API', error);
  process.exit(1);
});
