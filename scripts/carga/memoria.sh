# shellcheck shell=bash
# Proteção da máquina que roda o teste de carga. Use com source.
# O segundo argumento de cada função existe para o teste, com um arquivo falso.

available_mb() {
  awk '/^MemAvailable:/ { found = 1; print int($2 / 1024) }
    END { if (!found) exit 1 }' "${1:-/proc/meminfo}"
}

require_memory() {
  local minimum="$1" free
  free="$(available_mb "${2:-}")" || return 1
  if ((free < minimum)); then
    echo "Só há ${free} MB de memória livre e o teste pede ${minimum} MB. Feche programas antes de tentar." >&2
    return 1
  fi
}

# Derruba só o contêiner do k6 quando a memória acaba durante o teste. O
# laboratório continua ligado, para a limpeza do banco ainda acontecer.
watch_memory() {
  local container="$1" floor="$2" file="${3:-}" interval="${4:-2}" free low=0
  while sleep "$interval"; do
    free="$(available_mb "$file")" || free=0
    if ((free < floor)); then low=$((low + 1)); else low=0; fi
    if ((low >= 2)); then
      echo "Memória livre caiu para ${free} MB. Parando o teste para proteger a máquina." >&2
      docker kill "$container" >/dev/null 2>&1 || true
      return 0
    fi
  done
}
