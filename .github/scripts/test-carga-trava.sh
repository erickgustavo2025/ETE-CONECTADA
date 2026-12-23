#!/usr/bin/env bash
set -euo pipefail

# Confere a trava do teste de carga com processos falsos, sem Docker nem banco.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
dir="$(mktemp -d)"
holder=''
sleeper=''
finish() {
  if [[ -n "$holder" ]]; then kill "$holder" 2>/dev/null || true; fi
  if [[ -n "$sleeper" ]]; then kill "$sleeper" 2>/dev/null || true; fi
  rm -rf -- "$dir"
}
trap finish EXIT
fail() {
  echo "$1" >&2
  exit 1
}
try_lock() {
  bash -c 'source scripts/carga/trava.sh; lock_laboratory "$1"' _ "$1" 2>/dev/null
}

mkfifo "$dir/espera"
# O primeiro teste segura a trava e deixa um vigia em segundo plano, como o real.
bash -c '
  source scripts/carga/trava.sh
  lock_laboratory "$1/a.lock"
  sleep 60 9>&- &
  echo "$!" > "$1/vigia"
  touch "$1/pronto"
  read -r _ < "$1/espera"
' _ "$dir" &
holder=$!
for _ in {1..50}; do
  [[ -e "$dir/pronto" ]] && break
  sleep 0.1
done
[[ -e "$dir/pronto" ]] || fail 'O primeiro teste precisa conseguir a trava.'
sleeper="$(<"$dir/vigia")"

if try_lock "$dir/a.lock"; then fail 'O segundo teste no mesmo laboratório precisa ser recusado.'; fi
try_lock "$dir/b.lock" || fail 'Outro laboratório não pode ser bloqueado.'

# Morto à força, sem limpeza: a trava não pode ficar presa pelo vigia.
kill -KILL "$holder"
wait "$holder" 2>/dev/null || true
holder=''
kill -0 "$sleeper" || fail 'O vigia do ensaio precisava continuar vivo.'
try_lock "$dir/a.lock" || fail 'A trava precisa ser solta quando o teste morre.'

# O roteiro real pega a trava antes de registrar a limpeza que troca o banco.
lock_line="$(grep -n '^lock_laboratory ' scripts/carga-local.sh | cut -d: -f1)"
trap_line="$(grep -n '^trap finish EXIT' scripts/carga-local.sh | cut -d: -f1)"
if [[ -z "$lock_line" || -z "$trap_line" || "$lock_line" -ge "$trap_line" ]]; then
  fail 'A trava precisa vir antes da limpeza do banco.'
fi
echo 'Trava do teste de carga conferida.'
