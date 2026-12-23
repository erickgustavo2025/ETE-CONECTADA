#!/usr/bin/env bash
set -euo pipefail
umask 077

# Sobe o painel de monitoramento apontado para o laboratório FAP desta pasta.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
state="$PWD/tasks/fap-ghcr"
password_file="$PWD/tasks/monitoramento-senha"
action="${1:-subir}"

case "$action" in
  subir|parar) ;;
  *)
    echo 'Use bash scripts/monitoramento-local.sh subir ou parar.' >&2
    exit 2
    ;;
esac

if [[ ! -f "$state/id" ]]; then
  echo 'Suba antes o laboratório: bash scripts/fap-local.sh subir' >&2
  exit 1
fi
id="$(<"$state/id")"
[[ "$id" =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]] || exit 1
[[ -f "$password_file" ]] || openssl rand -hex 16 > "$password_file"

export ETE_FAP_REDE="ete-fap-${id:0:8}_default"
export GRAFANA_DOMINIO=127.0.0.1 GRAFANA_COOKIE_SEGURO=false GRAFANA_SENHA
GRAFANA_SENHA="$(<"$password_file")"
compose=(docker compose -f compose.monitoramento.yaml -f compose.monitoramento.lab.yaml
  -p "ete-monitoramento-${id:0:8}")

if [[ "$action" == parar ]]; then
  "${compose[@]}" stop
  exit 0
fi

if ! docker network inspect "$ETE_FAP_REDE" >/dev/null 2>&1; then
  echo 'O laboratório está desligado. Rode: bash scripts/fap-local.sh subir' >&2
  exit 1
fi
"${compose[@]}" up -d --build --wait --wait-timeout 180

printf '%s\n' \
  'Painel: http://127.0.0.1:3445' \
  'Usuário: admin' \
  "Senha: no arquivo $password_file"
