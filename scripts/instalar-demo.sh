#!/usr/bin/env bash
# Sobe o site e o portal pelas imagens do GHCR com banco PostgreSQL LOCAL e
# contas de demonstração prontas. Não acessa o Neon. Uso:
#   curl -fsSL https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/demo-fap/scripts/instalar-demo.sh | bash
# ou, dentro do repositório: bash scripts/instalar-demo.sh
set -euo pipefail

# Com `curl ... | bash` a entrada do bash é o próprio script. Os comandos abaixo
# leem /dev/null para não consumirem o resto dele.

repo='https://github.com/erickgustavo2025/ETE-CONECTADA.git'
if [[ ! -f scripts/fap-local.sh ]]; then
  # A preparação do banco precisa do histórico Git do commit das imagens.
  [[ -d ETE-CONECTADA ]] || git clone --branch demo-fap "$repo" </dev/null
  cd ETE-CONECTADA
  git pull --ff-only </dev/null
fi

bash scripts/fap-local.sh subir </dev/null

# Contas de demonstração, todas com a senha Demo@12345. Só neste banco local.
# Contas prontas para 5 alunos de cada turma (os outros 5 ficam livres para
# testar o Primeiro acesso) e três professores.
bash scripts/fap-local.sh banco <<'SQL'
INSERT INTO accounts (student_id, email, password_hash, role, status)
SELECT s.id, 'aluno.' || s.school_registration || '@eteconectada.invalid', 'scrypt$b5b2bcf7203a16fa2f91498aaf5826df$ca7de83f88c830c2348268f9607d5fd66cdb6387be10094506ca1a3ec05c3a6b77ea20ecd639b8968a44e239d080d1699e25a6d186e22c818e99eb4210a7cddb', 'student', 'active'
FROM students s
WHERE s.school_registration ~ '^99(003|004)0[1-5]$'
  AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.student_id = s.id);
INSERT INTO accounts (staff_name, email, password_hash, role, status)
SELECT v.nome, v.email, 'scrypt$b5b2bcf7203a16fa2f91498aaf5826df$ca7de83f88c830c2348268f9607d5fd66cdb6387be10094506ca1a3ec05c3a6b77ea20ecd639b8968a44e239d080d1699e25a6d186e22c818e99eb4210a7cddb', 'secretary', 'active'
FROM (VALUES
  ('[DEMO] Secretaria de Demonstração', 'secretaria.demo@eteconectada.invalid'),
  ('[DEMO] Professora Marina', 'professor.demo@eteconectada.invalid'),
  ('[DEMO] Professor Carlos', 'professor2.demo@eteconectada.invalid'),
  ('[DEMO] Professora Ana', 'professor3.demo@eteconectada.invalid')
) AS v(nome, email)
WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.email = v.email);
SQL

cat <<'FIM'

Pronto. Abra no Chrome, Edge ou Firefox (sem certificado, endereços com http://):
  Site:   http://site.ete.localhost:3443
  Portal: http://portal.ete.localhost:3444/login
  E-mails do laboratório: http://127.0.0.1:8025

Logins de demonstração (senha de TODOS: Demo@12345)
  Alunos com login pronto (5 de cada turma):
     Integrado:   aluno.9900301@ até aluno.9900305@eteconectada.invalid
     Subsequente: aluno.9900401@ até aluno.9900405@eteconectada.invalid
  Os outros 5 de cada turma NÃO têm conta: use o Primeiro acesso
  (http://portal.ete.localhost:3444/cadastro) com estes dados:
     Matrícula  Nascimento  Pai ou mãe                CPF
     9900306    06/06/2008  César Barros Mota         99999030610
     9900307    24/07/2008  Beatriz Leal Torres       99999030700
     9900308    13/08/2008  Daniel Vale Castro        99999030882
     9900309    30/09/2008  Ana Duarte Lima           99999030963
     9900310    11/10/2008  Bruno Rocha Melo          99999031005
     9900406    06/02/2005  Responsável Fictício Fap  99999040683
     9900407    07/02/2005  Responsável Fictício Fap  99999040764
     9900408    08/02/2005  Responsável Fictício Fap  99999040845
     9900409    09/02/2005  Responsável Fictício Fap  99999040926
     9900410    10/02/2005  Responsável Fictício Fap  99999041060
  O link de confirmação chega em http://127.0.0.1:8025.
  Secretaria:  secretaria.demo@eteconectada.invalid
  Professores (conta de equipe, acesso de secretaria):
     professor.demo@  professor2.demo@  professor3.demo@eteconectada.invalid

Parar:  bash scripts/fap-local.sh parar
Banco:  bash scripts/fap-local.sh banco
FIM
