#!/bin/sh
set -eu
cd "$(mktemp -d)"
mkdir -p apps/site apps/portal
cp /source/package.json /source/package-lock.json .
cp /source/apps/site/package.json apps/site/
cp /source/apps/portal/package.json /source/apps/portal/prisma.config.ts /source/apps/portal/tsconfig.json apps/portal/
cp -R /source/apps/portal/prisma /source/apps/portal/src /source/apps/portal/scripts apps/portal/
cp -R /source/shared .

export NODE_ENV=test ALLOW_TEST_DATABASE_WRITES=true TEST_DATABASE_NAME=ete_test_fap
export TEST_DATABASE_URL="postgresql://ete_maint:$(cat /local/db-password)@127.0.0.1:5432/ete_test_fap"
export DIRECT_URL="$TEST_DATABASE_URL" DATABASE_URL="$TEST_DATABASE_URL"
npm ci --ignore-scripts --no-audit --no-fund
# Uma revisão antiga das imagens não deve reaproveitar um banco mais novo.
node --input-type=module <<'JS'
import { readdir } from 'node:fs/promises';
import pg from 'pg';

const migrations = new Set(await readdir('apps/portal/prisma/migrations'));
const client = new pg.Client({ connectionString: process.env.DIRECT_URL });
try {
  await client.connect();
  const { rows: [catalog] } = await client.query(
    "SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present",
  );
  if (catalog.present) {
    const { rows } = await client.query(
      'SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
    );
    if (rows.some(({ migration_name }) => !migrations.has(migration_name)))
      throw new Error('Banco local com migrações mais novas que as imagens. Atualize o par de imagens antes de reutilizar o volume.');
  }
} finally {
  await client.end();
}
JS

npm run db:generate --workspace @ete-conectada/portal
npm run db:demo:devops
npm run db:provision-runtime --workspace @ete-conectada/portal -- ete_portal_fap
cd apps/portal
node --import tsx scripts/seed-fap-staff.ts
