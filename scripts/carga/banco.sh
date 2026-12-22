# shellcheck shell=bash disable=SC2154
# Troca o banco do laboratório por uma cópia descartável. Use com source,
# depois de definir a variável project.
#
# Declaração emitida não pode ser apagada: o banco recusa, para proteger o
# histórico. Então o teste de emissão usa uma cópia inteira do banco e a
# descarta no fim. O banco original só muda de nome e volta sem alteração.

maintenance() {
  docker exec -i "$project-db-1" psql -X -q -At -v ON_ERROR_STOP=1 -U ete_maint -d postgres "$@"
}

copy_in_use() {
  [[ "$(maintenance -c "SELECT count(*) FROM pg_database WHERE datname = 'ete_fap_guardado'")" == 1 ]]
}

start_portal() {
  local attempt
  docker start "$project-portal-1" >/dev/null
  for attempt in {1..60}; do
    if [[ "$(docker inspect --format '{{.State.Health.Status}}' "$project-portal-1")" == healthy ]]; then
      # O proxy guarda o endereço antigo do portal até reiniciar.
      docker restart "$project-proxy-1" >/dev/null
      return 0
    fi
    sleep 2
  done
  echo "O portal do laboratório não voltou depois de $attempt tentativas." >&2
  return 1
}

restore_database() {
  if ! copy_in_use; then
    # A troca pode ter falhado com o portal já parado.
    if [[ "$(docker inspect --format '{{.State.Running}}' "$project-portal-1")" != true ]]; then start_portal; fi
    return 0
  fi
  docker stop --time 10 "$project-portal-1" >/dev/null
  maintenance -c 'DROP DATABASE IF EXISTS ete_test_fap WITH (FORCE)' \
    -c 'ALTER DATABASE ete_fap_guardado RENAME TO ete_test_fap'
  start_portal
}

# A cópia não herda as permissões do banco, e o portal recusa um banco que
# deixa criar tabelas temporárias.
use_database_copy() {
  # Um teste interrompido à força pode ter deixado a cópia no lugar.
  restore_database
  docker stop --time 10 "$project-portal-1" >/dev/null
  maintenance -c 'ALTER DATABASE ete_test_fap RENAME TO ete_fap_guardado' \
    -c 'CREATE DATABASE ete_test_fap TEMPLATE ete_fap_guardado' \
    -c 'REVOKE CREATE, TEMPORARY ON DATABASE ete_test_fap FROM PUBLIC' \
    -c 'GRANT CONNECT ON DATABASE ete_test_fap TO ete_portal_fap'
  start_portal
}
