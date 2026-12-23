#!/usr/bin/env bash
set -euo pipefail

# Confere as imagens do monitoramento sem visitar nenhum site.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
export GRAFANA_DOMINIO=127.0.0.1 GRAFANA_SENHA
GRAFANA_SENHA="$(openssl rand -hex 16)"
project="ete-monitoramento-teste-$$"
compose=(docker compose -f compose.monitoramento.yaml -p "$project")

"${compose[@]}" config --quiet
if GRAFANA_SENHA='' "${compose[@]}" config --quiet 2>/dev/null; then
  echo 'O Compose precisa recusar a subida sem a senha do Grafana.' >&2
  exit 1
fi
if "${compose[@]}" config | grep -qE '^ +(published|privileged|pid|network_mode):|docker\.sock|type: bind'; then
  echo 'O monitoramento não publica portas nem monta pastas da máquina.' >&2
  exit 1
fi

trap '"${compose[@]}" down --volumes --rmi local >/dev/null 2>&1' EXIT
"${compose[@]}" build --quiet

"${compose[@]}" run --rm --no-deps --entrypoint promtool prometheus \
  check config /etc/prometheus/prometheus.yml
docker run --rm --network none --entrypoint promtool --workdir /regras \
  -v "$PWD/infra/monitoramento/prometheus:/regras:ro" \
  "$("${compose[@]}" config --images prometheus | grep prometheus)" test rules alertas.test.yml
"${compose[@]}" run --rm --no-deps sonda \
  --config.file=/etc/blackbox_exporter/config.yml --config.check

# O Grafana sobe sozinho, sem o Prometheus, para conferir o que ele carregou.
"${compose[@]}" up -d --no-deps --wait --wait-timeout 120 grafana
api() {
  "${compose[@]}" exec -T -e "CAMINHO=$1" grafana sh -c \
    'wget -q -O - "http://admin:$GF_SECURITY_ADMIN_PASSWORD@127.0.0.1:3000$CAMINHO"'
}
api /api/dashboards/uid/ete-visao-geral | grep -q '"title":"Visão geral"'
api /api/datasources/uid/prometheus | grep -q '"url":"http://prometheus:9090"'
api /api/v1/provisioning/contact-points | grep -q '"name":"equipe"'
api /api/v1/provisioning/alert-rules/alertas-prometheus | grep -q '"provenance":"file"'
if "${compose[@]}" exec -T grafana wget -q -O /dev/null http://127.0.0.1:3000/api/search 2>/dev/null; then
  echo 'O painel não pode abrir sem login.' >&2
  exit 1
fi
echo 'OK: configuração, regras, painel e alertas do monitoramento.'
