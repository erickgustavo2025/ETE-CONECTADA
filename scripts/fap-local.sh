#!/usr/bin/env bash
set -euo pipefail
umask 077

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export ETE_FAP_STATE="$PWD/tasks/fap-ghcr"
action="${1:-subir}"

case "$action" in
  subir|parar|banco) ;;
  *)
    echo 'Use bash scripts/fap-local.sh subir, parar ou banco.' >&2
    exit 2
    ;;
esac

if ! docker compose version >/dev/null 2>&1 || ! docker info --format '{{.ServerVersion}}' >/dev/null 2>&1; then
  echo 'Abra o Docker e confirme que o Docker Compose está disponível.' >&2
  exit 1
fi

certificate() {
  local dir="$1"
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
    -keyout "$dir/ca.key" -out "$dir/ca.pem" -subj '/CN=ETE FAP laboratorio local' \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' 2>/dev/null
  openssl req -new -newkey rsa:2048 -nodes -keyout "$dir/server.key" \
    -out "$dir/server.csr" -subj '/CN=portal.ete.localhost' 2>/dev/null
  cat > "$dir/server.ext" <<'EOF'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:portal.ete.localhost,DNS:site.ete.localhost,DNS:mail
EOF
  openssl x509 -req -in "$dir/server.csr" -CA "$dir/ca.pem" -CAkey "$dir/ca.key" \
    -CAcreateserial -days 365 -extfile "$dir/server.ext" -out "$dir/server.pem" 2>/dev/null
  rm -- "$dir/server.csr" "$dir/server.ext" "$dir/ca.srl" "$dir/ca.key"
}

prepare_state() (
  mkdir -p tasks
  mkdir -- "$ETE_FAP_STATE"
  trap 'rmdir -- "$ETE_FAP_STATE" 2>/dev/null || true' EXIT
  dir="$(mktemp -d "$PWD/tasks/fap-config.XXXXXXXX")"
  trap 'rm -rf -- "$dir"; rmdir -- "$ETE_FAP_STATE" 2>/dev/null || true' EXIT
  uuid="$(openssl rand -hex 16)"
  id="${uuid:0:8}-${uuid:8:4}-${uuid:12:4}-${uuid:16:4}-${uuid:20:12}"
  pg_runtime="$(openssl rand -hex 32)"
  smtp_password="$(openssl rand -hex 32)"
  openssl rand -hex 32 > "$dir/db-password"
  {
    printf "COMMENT ON DATABASE ete_test_fap IS 'ETE_CONECTADA_TEST:%s';\n" "$id"
    printf "CREATE ROLE ete_portal_fap LOGIN PASSWORD '%s';\n" "$pg_runtime"
  } > "$dir/init.sql"
  printf '%s\n' "$id" > "$dir/id"
  printf 'postgresql://ete_portal_fap:%s@db:5432/ete_test_fap\n' "$pg_runtime" > "$dir/portal-url"
  printf 'fap:%s\n' "$smtp_password" > "$dir/mail-auth"
  certificate "$dir"
  # Os usuários sem root dos contêineres leem os arquivos dentro desta pasta privada.
  chmod 644 "$dir"/{db-password,init.sql,portal-url,mail-auth,ca.pem,server.pem,server.key}
  mv -- "$dir"/* "$ETE_FAP_STATE/"
  rmdir -- "$dir"
  trap - EXIT
)

if [[ ! -d "$ETE_FAP_STATE" ]]; then
  if [[ "$action" == parar ]]; then
    echo 'O laboratório ainda não foi iniciado nesta pasta.'
    exit 0
  fi
  if [[ "$action" == banco ]]; then
    echo 'Inicie o laboratório nesta pasta antes de abrir o banco.' >&2
    exit 1
  fi
  prepare_state
fi

ETE_FAP_ID="$(<"$ETE_FAP_STATE/id")"
mail_auth="$(<"$ETE_FAP_STATE/mail-auth")"
[[ "$ETE_FAP_ID" =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]] || exit 1
[[ "$mail_auth" =~ ^fap:([0-9a-f]{64})$ ]] || exit 1
ETE_FAP_MAIL_PASSWORD="${BASH_REMATCH[1]}"
export ETE_FAP_ID ETE_FAP_MAIL_PASSWORD
compose=(docker compose -f compose.fap.yaml -p "ete-fap-${ETE_FAP_ID:0:8}")
# demo-fap: modo aula (http://, sem certificado) por padrão. ETE_FAP_MODO=https na
# primeira subida mantém o modo com certificado. A escolha fica guardada no estado.
if [[ ! -f "$ETE_FAP_STATE/modo" ]]; then
  printf '%s\n' "${ETE_FAP_MODO:-aula}" > "$ETE_FAP_STATE/modo"
fi
modo="$(<"$ETE_FAP_STATE/modo")"
if [[ "$modo" == aula ]]; then
  compose+=(-f compose.aula.yaml)
  scheme=http
else
  scheme=https
fi

if [[ "$action" == parar ]]; then
  "${compose[@]}" stop
  exit 0
fi

if [[ "$action" == banco ]]; then
  tty_args=()
  if [[ ! -t 0 || ! -t 1 ]]; then tty_args=(-T); fi
  exec "${compose[@]}" exec "${tty_args[@]}" db psql -X -U ete_maint -d ete_test_fap
fi

prepare_database() (
  "${compose[@]}" pull site portal
  site_image="$("${compose[@]}" config --images site |
    grep -E '/ete-conectada-site@sha256:[0-9a-f]{64}$')"
  portal_image="$("${compose[@]}" config --images portal |
    grep -E '/ete-conectada-portal@sha256:[0-9a-f]{64}$')"
  label='{{ index .Config.Labels "org.opencontainers.image.revision" }}'
  revision="$(docker image inspect --format "$label" "$portal_image")"
  site_revision="$(docker image inspect --format "$label" "$site_image")"
  if [[ ! "$revision" =~ ^[0-9a-f]{40}$ || "$site_revision" != "$revision" ]]; then
    echo 'As imagens do site e portal precisam vir do mesmo commit.' >&2
    exit 1
  fi
  if ! git cat-file -e "$revision^{commit}" 2>/dev/null; then
    echo "O clone Git precisa conter a revisão $revision das imagens do FAP." >&2
    exit 1
  fi

  export ETE_FAP_SOURCE
  ETE_FAP_SOURCE="$(mktemp -d "$PWD/tasks/fap-source.XXXXXXXX")"
  trap 'find "$ETE_FAP_SOURCE" -depth -delete' EXIT
  git archive --format=tar "$revision" -- \
    package.json package-lock.json apps/site/package.json \
    apps/portal/package.json apps/portal/prisma.config.ts apps/portal/tsconfig.json \
    apps/portal/prisma apps/portal/src apps/portal/scripts shared |
    tar -xf - -C "$ETE_FAP_SOURCE"
  printf 'Preparando o PostgreSQL do FAP com a revisão %s.\n' "$revision"
  "${compose[@]}" up -d --wait --wait-timeout 120 db mail
  "${compose[@]}" --profile preparacao run --rm -T prepare
)

openssl verify -CAfile "$ETE_FAP_STATE/ca.pem" -verify_hostname mail "$ETE_FAP_STATE/server.pem" >/dev/null
prepare_database
"${compose[@]}" up -d --wait --wait-timeout 180 site portal proxy

printf '%s\n' \
  "Site: $scheme://site.ete.localhost:3443" \
  "Portal: $scheme://portal.ete.localhost:3444/login" \
  'Caixa de e-mails: http://127.0.0.1:8025' \
  'PostgreSQL: bash scripts/fap-local.sh banco'
if [[ "$modo" != aula ]]; then
  printf 'Certificado local: %s\n' "$ETE_FAP_STATE/ca.pem"
fi
