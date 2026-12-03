import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required to apply database migrations.');
}

const sql = neon(connectionString);
const migrationsDirectory = join(process.cwd(), 'db', 'migrations');

await sql.query(`
  create table if not exists schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  )
`);

const files = (await readdir(migrationsDirectory))
  .filter((file) => /^\\d+_[a-z0-9_-]+\\.sql$/i.test(file))
  .sort();

for (const file of files) {
  const version = file.replace(/\\.sql$/i, '');
  const applied = await sql.query(
    'select version from schema_migrations where version = $1 limit 1',
    [version],
  );
  if (applied.length) {
    console.log(`Already applied: ${version}`);
    continue;
  }

  const source = await readFile(join(migrationsDirectory, file), 'utf8');
  const statements = source
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);

  for (const statement of statements) {
    await sql.query(statement);
  }

  await sql.query(
    'insert into schema_migrations(version) values ($1)',
    [version],
  );
  console.log(`Applied: ${version}`);
}
