#!/usr/bin/env bash
set -euo pipefail
umask 077

# Teste de carga contra o laboratório FAP desta pasta, com alunos fictícios.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/carga/memoria.sh
source scripts/carga/memoria.sh
# shellcheck source=scripts/carga/banco.sh
source scripts/carga/banco.sh
# shellcheck source=scripts/carga/trava.sh
source scripts/carga/trava.sh
state="$PWD/tasks/fap-ghcr"
results="$PWD/tasks/carga"
test_name="${1:-}"
profile="${2:-turma}"
students=200
cpus="${CARGA_CPUS:-2}"
# Folga em MB para começar, já com o laboratório ligado.
memory_start=1280
# Abaixo disto durante o teste, o k6 é parado.
memory_floor=700
k6_memory=512m
k6_image='grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276'

if [[ ! "$test_name" =~ ^(site|portal|emissao)$ || ! "$profile" =~ ^(leve|turma|pico|escola)$ ]] ||
  [[ "$profile" == escola && "$test_name" != emissao ]]; then
  echo 'Use bash scripts/carga-local.sh site|portal [leve|turma|pico] ou emissao [leve|turma|pico|escola].' >&2
  exit 2
fi
if [[ "$test_name" == emissao ]]; then
  case "$profile" in
    leve) students=3 ;;
    turma) students=40 ;;
    pico) students=200 ;;
    # A escola inteira pedindo a declaração ao mesmo tempo.
    escola)
      students=811
      memory_start=4096
      k6_memory=2g
      ;;
  esac
fi
if [[ ! "$cpus" =~ ^[1-8]$ ]]; then
  echo 'CARGA_CPUS precisa ser um número de 1 a 8.' >&2
  exit 2
fi
require_memory "$memory_start" || exit 1
if [[ ! -f "$state/id" ]]; then
  echo 'Suba antes o laboratório: bash scripts/fap-local.sh subir' >&2
  exit 1
fi
id="$(<"$state/id")"
[[ "$id" =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]] || exit 1
project="ete-fap-${id:0:8}"
# Antes da limpeza automática: quem não pegou a trava não pode mexer no banco.
lock_laboratory "$state/carga.lock" || exit 1
if [[ "$(docker inspect --format '{{.State.Running}}' "$project-proxy-1" 2>/dev/null)" != true ]]; then
  echo 'O laboratório está desligado. Rode: bash scripts/fap-local.sh subir' >&2
  exit 1
fi

database() {
  docker exec -i "$project-db-1" psql -X -q -v ON_ERROR_STOP=1 "$@" -U ete_maint -d ete_test_fap
}

# Só apaga o que este teste cria, reconhecido pela origem do registro.
remove_students() {
  database <<'SQL'
DELETE FROM students WHERE import_source_id LIKE 'carga:%';
SQL
}

create_students() {
  local password_hash
  password_hash="$(docker exec -e SENHA="$password" "$project-portal-1" node -e '
    const { randomBytes, scryptSync } = require("node:crypto");
    const salt = randomBytes(16);
    const digest = scryptSync(process.env.SENHA, salt, 64);
    console.log(["scrypt", salt.toString("hex"), digest.toString("hex")].join("$"));
  ')"
  database -v "alunos=$students" -v "senha=$password_hash" <<'SQL'
BEGIN;
INSERT INTO students (full_name, birth_date, import_source_id)
SELECT 'Aluno Fictício Carga ' || lpad(n::text, 4, '0'), '2008-01-15', 'carga:' || lpad(n::text, 4, '0')
FROM generate_series(1, :alunos) AS n;
INSERT INTO accounts (student_id, email, password_hash, status, role)
SELECT id, 'carga-' || substr(import_source_id, 7) || '@example.invalid', :'senha', 'active', 'student'
FROM students WHERE import_source_id LIKE 'carga:%';
-- As imagens publicadas até 9226d60 só emitem com a filiação preenchida.
INSERT INTO student_details (student_id, parent_one, parentage_source, birth_city, birth_state, birth_country, birthplace_source)
SELECT id, 'Responsável Fictício Carga', 'SCHOOL_RECORD', 'Gravatá', 'PE', 'BR', 'SCHOOL_RECORD'
FROM students WHERE import_source_id LIKE 'carga:%';
-- O número da matrícula é previsível para o roteiro saber qual pedir.
INSERT INTO enrollments (id, student_id, mode, class_name, grade, course_label, status, period_label, valid_from, valid_until, reviewed_at)
SELECT ('00000000-0000-4000-8000-' || lpad(substr(import_source_id, 7), 12, '0'))::uuid,
  id, 'INTEGRADO', 'Turma Carga', 2, 'DS', 'ACTIVE', '2026', '2026-01-01', '2099-12-31', now()
FROM students WHERE import_source_id LIKE 'carga:%';
COMMIT;
SQL
}

# O k6 vê as respostas; o banco mostra se cada aluno ficou com uma declaração só.
check_issued() {
  local expected="$1" row students_done documents requests current archived
  row="$(database -At -F ' ' <<'SQL'
WITH alunos AS (SELECT id FROM students WHERE import_source_id LIKE 'carga:%')
SELECT
  (SELECT count(DISTINCT student_id) FROM declaration_documents WHERE student_id IN (SELECT id FROM alunos)),
  (SELECT count(*) FROM declaration_documents WHERE student_id IN (SELECT id FROM alunos)),
  (SELECT count(*) FROM declaration_requests WHERE student_id IN (SELECT id FROM alunos)),
  (SELECT count(*) FROM declaration_current_issues WHERE student_id IN (SELECT id FROM alunos)),
  (SELECT count(DISTINCT a.sha256) FROM declaration_pdf_archives a
    JOIN declaration_documents d ON d.archive_sha256 = a.sha256
    WHERE d.student_id IN (SELECT id FROM alunos));
SQL
)"
  read -r students_done documents requests current archived <<< "$row"
  echo "No banco: $students_done alunos, $documents declarações, $requests pedidos, $current atuais e $archived PDFs."
  if [[ "$row" != "$expected $expected $expected $expected $expected" ]]; then
    echo "O banco precisava ter $expected de cada: falta ou sobra declaração." >&2
    return 1
  fi
}

watcher=''
finish() {
  if [[ -n "$watcher" ]]; then
    kill "$watcher" 2>/dev/null || true
    wait "$watcher" 2>/dev/null || true
  fi
  case "$test_name" in
    portal) remove_students ;;
    emissao) restore_database ;;
  esac
}
trap finish EXIT

mkdir -p "$results"
password="$(openssl rand -hex 16)"
if [[ "$test_name" == portal ]]; then
  remove_students
  create_students
elif [[ "$test_name" == emissao ]]; then
  use_database_copy
  create_students
fi

watch_memory "$project-carga" "$memory_floor" 9>&- &
watcher=$!

result=0
# O k6 usa a rede do proxy e confia só na autoridade local do laboratório.
CARGA_SENHA="$password" docker run --rm --name "$project-carga" \
  --network "container:$project-proxy-1" --user "$(id -u):$(id -g)" \
  --cap-drop ALL --security-opt no-new-privileges --memory "$k6_memory" --cpus "$cpus" \
  -e CARGA_SENHA -e "CARGA_ALUNOS=$students" -e "CARGA_PERFIL=$profile" \
  -e SSL_CERT_FILE=/local/ca.pem -e K6_NO_USAGE_REPORT=true \
  -v "$state/ca.pem:/local/ca.pem:ro" \
  -v "$PWD/scripts/carga:/carga:ro" -v "$results:/resultados" \
  "$k6_image" run --quiet "/carga/$test_name.js" || result=$?
if [[ "$test_name" == emissao ]]; then check_issued "$students" || result=1; fi
exit "$result"
