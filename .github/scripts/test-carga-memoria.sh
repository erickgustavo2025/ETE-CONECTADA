#!/usr/bin/env bash
set -euo pipefail

# Confere a proteção de memória do teste de carga com números falsos.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
# shellcheck source=scripts/carga/memoria.sh
source scripts/carga/memoria.sh
dir="$(mktemp -d)"
trap 'rm -rf -- "$dir"' EXIT
memory() { printf 'MemTotal: 7282000 kB\nMemAvailable: %s kB\n' "$(($1 * 1024))" > "$dir/meminfo"; }
fail() {
  echo "$1" >&2
  exit 1
}

memory 1536
require_memory 1536 "$dir/meminfo" || fail 'O mínimo exato precisa ser aceito.'
memory 1535
if require_memory 1536 "$dir/meminfo" 2>/dev/null; then fail 'Pouca memória precisa ser recusada.'; fi
echo 'MemTotal: 1 kB' > "$dir/meminfo"
if require_memory 1536 "$dir/meminfo" 2>/dev/null; then fail 'Sem leitura da memória, o teste não pode começar.'; fi

# O vigia só pode derrubar o contêiner do teste, e só com pouca memória.
docker() { echo "$*" >> "$dir/docker"; }
memory 2000
watch_memory ete-fap-0-carga 700 "$dir/meminfo" 0.05 2>/dev/null &
watcher=$!
sleep 0.5
[[ ! -e "$dir/docker" ]] || fail 'Com folga, o teste precisa continuar.'
memory 500
wait "$watcher"
[[ "$(<"$dir/docker")" == 'kill ete-fap-0-carga' ]] || fail 'O vigia precisa parar o contêiner do teste.'
echo 'Proteção de memória conferida.'
