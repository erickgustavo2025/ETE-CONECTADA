#!/usr/bin/env bash
set -euo pipefail

# Ensaio de capacidade na VPS: a carga vai para uma cópia do laboratório, com
# banco e alunos fictícios. O portal real só recebe uma visita leve a cada 5
# segundos, para o ensaio parar sozinho se ele ficar lento.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
portal="${1:-}"
profile="${2:-turma}"
if [[ ! "$portal" =~ ^https://[a-z0-9.-]+(:[0-9]+)?$ || ! "$profile" =~ ^(turma|pico)$ ]]; then
  echo 'Use bash scripts/ensaio-vps.sh https://<portal-real> [turma|pico].' >&2
  exit 2
fi

free_mb="$(awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo)"
disk_mb="$(df -Pm . | awk 'NR == 2 { print $4 }')"
if ((free_mb < 3072 || disk_mb < 8192)); then
  echo "Sem folga para o ensaio: ${free_mb} MB de memória e ${disk_mb} MB de disco livres. São necessários 3072 e 8192." >&2
  exit 1
fi

# Um arquivo estático: não consulta o banco real.
portal_is_well() {
  curl --silent --fail --output /dev/null --max-time 2 "$portal/icons/login.png"
}
if ! portal_is_well; then
  echo 'O portal real não respondeu em 2 segundos. O ensaio não vai começar.' >&2
  exit 1
fi

trap 'bash scripts/fap-local.sh parar >/dev/null 2>&1 || true' EXIT
bash scripts/fap-local.sh subir
id="$(<tasks/fap-ghcr/id)"
project="ete-fap-${id:0:8}"
docker update --cpus 1 "$project-site-1" "$project-portal-1" >/dev/null

run() {
  local slow=0 load
  CARGA_CPUS=1 bash scripts/carga-local.sh "$1" "$2" &
  load=$!
  while kill -0 "$load" 2>/dev/null; do
    if portal_is_well; then slow=0; else slow=$((slow + 1)); fi
    if ((slow >= 2)); then
      echo 'O portal real ficou lento. Parando o ensaio.' >&2
      docker stop --time 5 "$project-carga" >/dev/null 2>&1 || true
      wait "$load" || true
      exit 1
    fi
    sleep 5
  done
  wait "$load"
}

run site leve
run portal leve
run site "$profile"
run portal "$profile"
echo 'Ensaio concluído. Resultados em tasks/carga.'
