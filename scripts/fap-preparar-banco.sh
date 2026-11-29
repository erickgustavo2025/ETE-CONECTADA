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
cd apps/portal
node --import tsx scripts/seed-fap-staff.ts
