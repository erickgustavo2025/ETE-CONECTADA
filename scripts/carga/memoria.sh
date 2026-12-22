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
