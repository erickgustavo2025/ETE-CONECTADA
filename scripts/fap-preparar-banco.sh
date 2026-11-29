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
npm run db:generate --workspace @ete-conectada/portal
npm run db:demo:devops
npm run db:provision-runtime --workspace @ete-conectada/portal -- ete_portal_fap
# A imagem fixada no laboratório usa a lista de permissões anterior à EC134.
# Preserve essa política até trocar o digest do portal pela próxima release.
if grep -qF 'ete-conectada-portal@sha256:dbf5808fe1fb1bddbe6dfc9b1ab45050c74b159ed975c3c2e5c94c6445b4ef51' /source/compose.fap.yaml; then
  node --input-type=module <<'JS'
import pg from 'pg';
const client = new pg.Client({ connectionString: process.env.DIRECT_URL });
try {
  await client.connect();
  await client.query('REVOKE SELECT, INSERT ON public.manual_school_records FROM ete_portal_fap');
} finally {
  await client.end();
}
JS
fi
cd apps/portal
node --import tsx scripts/seed-fap-staff.ts
