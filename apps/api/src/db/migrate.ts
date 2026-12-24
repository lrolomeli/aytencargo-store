import fs from 'node:fs/promises';
import path from 'node:path';
import { pool, waitForDatabase } from './client';

async function main(): Promise<void> {
  await waitForDatabase();

  const migrationsDir =
    process.env.MIGRATIONS_DIR ?? path.resolve(process.cwd(), 'src/db/migrations');

  await pool.query(`
    create table if not exists schema_migrations (
      id text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const files = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const alreadyApplied = await pool.query(
      'select 1 from schema_migrations where id = $1',
      [file],
    );
    if ((alreadyApplied.rowCount ?? 0) > 0) {
      console.log(`Migración ya aplicada: ${file}`);
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into schema_migrations (id) values ($1)', [file]);
      await client.query('commit');
      console.log(`Migración aplicada: ${file}`);
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }

  await pool.end();
}

main().catch((error) => {
  console.error('No se pudieron aplicar las migraciones', error);
  process.exit(1);
});
