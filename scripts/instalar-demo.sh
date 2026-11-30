#!/usr/bin/env bash
# Sobe o site e o portal pelas imagens do GHCR com banco PostgreSQL LOCAL e
# contas de demonstração prontas. Não acessa o Neon. Uso:
#   curl -fsSL https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/main/scripts/instalar-demo.sh | bash
# ou, dentro do repositório: bash scripts/instalar-demo.sh
set -euo pipefail

repo='https://github.com/erickgustavo2025/ETE-CONECTADA.git'
if [[ ! -f scripts/fap-local.sh ]]; then
  # A preparação do banco precisa do histórico Git do commit das imagens.
  [[ -d ETE-CONECTADA ]] || git clone "$repo"
  cd ETE-CONECTADA
  git pull --ff-only
fi

bash scripts/fap-local.sh subir

# Contas de demonstração (senha Demo@12345). Só neste banco local.
bash scripts/fap-local.sh banco <<'SQL'
INSERT INTO students (full_name, birth_date, school_registration)
SELECT '[DEMO] Aluno de Demonstração', DATE '2008-05-10', '9000001'
WHERE NOT EXISTS (SELECT 1 FROM students WHERE school_registration = '9000001');
INSERT INTO accounts (student_id, email, password_hash, role, status)
SELECT s.id, 'aluno.demo@eteconectada.invalid', 'scrypt$b5b2bcf7203a16fa2f91498aaf5826df$ca7de83f88c830c2348268f9607d5fd66cdb6387be10094506ca1a3ec05c3a6b77ea20ecd639b8968a44e239d080d1699e25a6d186e22c818e99eb4210a7cddb', 'student', 'active'
FROM students s WHERE s.school_registration = '9000001'
  AND NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'aluno.demo@eteconectada.invalid');
INSERT INTO accounts (staff_name, email, password_hash, role, status)
SELECT '[DEMO] Secretaria de Demonstração', 'secretaria.demo@eteconectada.invalid', 'scrypt$b5b2bcf7203a16fa2f91498aaf5826df$ca7de83f88c830c2348268f9607d5fd66cdb6387be10094506ca1a3ec05c3a6b77ea20ecd639b8968a44e239d080d1699e25a6d186e22c818e99eb4210a7cddb', 'secretary', 'active'
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'secretaria.demo@eteconectada.invalid');
INSERT INTO accounts (staff_name, email, password_hash, role, status)
SELECT '[DEMO] Professora de Demonstração', 'professor.demo@eteconectada.invalid', 'scrypt$b5b2bcf7203a16fa2f91498aaf5826df$ca7de83f88c830c2348268f9607d5fd66cdb6387be10094506ca1a3ec05c3a6b77ea20ecd639b8968a44e239d080d1699e25a6d186e22c818e99eb4210a7cddb', 'secretary', 'active'
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'professor.demo@eteconectada.invalid');
SQL

cat <<'FIM'

Pronto. Abra (importe antes tasks/fap-ghcr/ca.pem no navegador):
  Site:   https://site.ete.localhost:3443
  Portal: https://portal.ete.localhost:3444/login
  E-mails do laboratório: http://127.0.0.1:8025

Logins de demonstração (senha de todos: Demo@12345)
  Aluno:                 aluno.demo@eteconectada.invalid
  Secretaria:            secretaria.demo@eteconectada.invalid
  "Professor" (equipe):  professor.demo@eteconectada.invalid
Os alunos da Turma DevOps (10 Integrado + 10 Subsequente) criam a conta pelo
Primeiro acesso: veja docs/turma-devops.md.

Parar:  bash scripts/fap-local.sh parar
Banco:  bash scripts/fap-local.sh banco
FIM
