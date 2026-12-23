#!/usr/bin/env bash
# Troca o portal publicado do laboratório pelo código deste commit, para medir uma
# mudança antes de publicar a imagem. Aplica também as migrações dele no banco.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
  echo 'Construa a imagem nas máquinas do GitHub; ela pesa em um notebook.' >&2
  exit 2
fi
state="$PWD/tasks/fap-ghcr"
id="$(<"$state/id")"
[[ "$id" =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]]
mail_auth="$(<"$state/mail-auth")"
work="$(mktemp -d "$PWD/tasks/portal-branch.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/fonte"
git archive --format=tar HEAD | tar -xf - -C "$work/fonte"
export ETE_FAP_STATE="$state" ETE_FAP_ID="$id" ETE_FAP_MAIL_PASSWORD="${mail_auth#fap:}"
export ETE_FAP_SOURCE="$work/fonte"

docker build --quiet --target portal --tag ete-portal-branch:medicao "$work/fonte"
printf 'services:\n  portal:\n    image: ete-portal-branch:medicao\n    pull_policy: never\n' > "$work/compose.yaml"
compose=(docker compose --project-directory "$PWD" -f compose.fap.yaml -f "$work/compose.yaml" -p "ete-fap-${id:0:8}")
"${compose[@]}" --profile preparacao run --rm --no-deps prepare
"${compose[@]}" up --detach --no-deps --wait --wait-timeout 180 portal
# O proxy guarda o endereço antigo do portal.
"${compose[@]}" restart proxy
echo "Portal do laboratório trocado pelo código de $(git rev-parse --short HEAD)."
