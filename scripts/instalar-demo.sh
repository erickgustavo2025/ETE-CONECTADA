#!/usr/bin/env bash
# Sobe o site e o portal pelas imagens do GHCR com banco PostgreSQL LOCAL e
# contas de demonstração prontas. Não acessa o Neon. Uso:
#   curl -fsSL https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/demo-fap/scripts/instalar-demo.sh | bash
# ou, dentro do repositório: bash scripts/instalar-demo.sh
set -euo pipefail

repo='https://github.com/erickgustavo2025/ETE-CONECTADA.git'

# Mostra o que houve e o que fazer, uma linha por argumento, e encerra.
parar_com() {
  printf '\nPAROU: %s\n' "$1" >&2
  shift
  printf '  %s\n' "$@" >&2
  exit 1
}

no_wsl() {
  [[ -n "${WSL_DISTRO_NAME:-}" ]] || grep -qi microsoft /proc/version 2>/dev/null
}

conferir_sistema() {
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*)
      parar_com 'este terminal é o Git Bash. O laboratório roda no Ubuntu (WSL).' \
        'Feche esta janela, abra o Ubuntu pelo menu Iniciar e cole o mesmo comando lá.' \
        'Se o Ubuntu não aparece no menu: abra o PowerShell como administrador,' \
        'rode wsl --install e reinicie o computador.'
      ;;
  esac

  local programa
  for programa in git openssl; do
    command -v "$programa" >/dev/null 2>&1 ||
      parar_com "falta o programa $programa." \
        "No Ubuntu, instale com: sudo apt update && sudo apt install -y $programa" \
        'Depois cole o comando de instalação de novo.'
  done
}

conferir_docker() {
  # Sem a integração do WSL, o Docker Desktop deixa um "docker" que só mostra um aviso.
  if ! docker --version >/dev/null 2>&1; then
    if no_wsl; then
      parar_com 'o Ubuntu não está enxergando o Docker.' \
        '1. Abra o Docker Desktop no Windows (instale em https://www.docker.com/products/docker-desktop se não tiver).' \
        '2. Vá em Settings > Resources > WSL integration, ligue o Ubuntu e clique em Apply.' \
        '3. Feche o Ubuntu, abra de novo e cole o comando outra vez.'
    fi
    parar_com 'o Docker não está instalado.' \
      'Instale pelo guia https://docs.docker.com/get-started/get-docker/ e cole o comando de novo.'
  fi

  # "docker info" devolve sucesso com o Docker desligado em algumas versões.
  local resposta
  if ! resposta="$(docker ps -q 2>&1)"; then
    if grep -qi 'permission denied' <<<"$resposta"; then
      parar_com 'seu usuário não tem permissão para usar o Docker.' \
        "Rode: sudo usermod -aG docker \"\$USER\"" \
        'Depois saia da sessão do computador, entre de novo e cole o comando outra vez.'
    fi
    if no_wsl; then
      parar_com 'o Docker está fechado.' \
        'Abra o Docker Desktop no Windows e espere aparecer "Engine running".' \
        'Depois cole o comando de novo.'
    fi
    parar_com 'o Docker está desligado.' \
      'Abra o Docker Desktop ou, no Linux, rode: sudo systemctl start docker' \
      'Depois cole o comando de novo.'
  fi

  # No motor Docker VMM do Windows, os contêineres não leem as pastas do Ubuntu e
  # não existe o soquete do Docker dentro dele.
  if no_wsl && [[ -z "${DOCKER_HOST:-}" && ! -S "${ETE_DEMO_SOQUETE:-/var/run/docker.sock}" ]]; then
    parar_com 'o Docker Desktop está no motor Docker VMM, que não lê as pastas do Ubuntu.' \
      'Vá em Settings > General > Virtual Machine Manager, escolha WSL 2 e clique em Apply & restart.' \
      'Quando voltar a aparecer "Engine running", cole o comando de novo.'
  fi

  # O modo aula usa !override no Compose, que existe a partir da 2.24.4.
  local minima='2.24.4' versao
  versao="$(docker compose version --short 2>/dev/null || true)"
  versao="${versao#v}"
  [[ -n "$versao" ]] ||
    parar_com 'falta o Docker Compose.' \
      'Atualize o Docker Desktop ou instale o pacote docker-compose-plugin.'
  [[ "$(printf '%s\n' "$minima" "$versao" | sort -V | head -n 1)" == "$minima" ]] ||
    parar_com "o Docker Compose é antigo ($versao). Precisa da versão $minima ou mais nova." \
      'Atualize o Docker Desktop ou o pacote docker-compose-plugin e cole o comando de novo.'
}

entrar_na_pasta() {
  # O arquivo .branch-demonstracao só existe na branch demo-fap.
  if [[ -f .branch-demonstracao && -f scripts/fap-local.sh ]]; then
    return
  fi
  # Dentro de uma cópia da main: baixa ao lado dela, sem mexer em nada.
  if [[ -f scripts/fap-local.sh ]]; then
    cd ..
  fi
  # Nas pastas do Windows (/mnt/c) o Docker fica lento e perde as permissões.
  if no_wsl && [[ "$PWD" == /mnt/* ]]; then
    cd "$HOME"
  fi

  local destino='ETE-CONECTADA'
  if [[ -e "$destino" && ! -f "$destino/.branch-demonstracao" ]]; then
    destino='ETE-CONECTADA-demo'
    echo "Já existe uma pasta ETE-CONECTADA de outra versão. Ela fica como está; vou usar $destino."
  fi
  if [[ ! -e "$destino" ]]; then
    # A preparação do banco precisa do histórico Git do commit das imagens.
    git clone --branch demo-fap "$repo" "$destino" </dev/null ||
      parar_com 'não consegui baixar o projeto.' \
        'Confira a internet e cole o comando de novo.'
  elif [[ ! -f "$destino/.branch-demonstracao" ]]; then
    parar_com "a pasta $PWD/$destino está incompleta." \
      "Se não tiver nada seu dentro dela, apague com: rm -rf \"$PWD/$destino\"" \
      'Depois cole o comando de novo.'
  fi
  cd "$destino"
  git pull --ff-only </dev/null ||
    echo 'Aviso: não deu para atualizar o projeto. Vou seguir com a versão que já está na pasta.'
}

porta_em_uso() {
  [[ -n "$(docker ps -q --filter "publish=$1")" ]] ||
    (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

conferir_portas() {
  local projeto='' porta
  if [[ -f tasks/fap-ghcr/id ]]; then
    projeto="$(<tasks/fap-ghcr/id)"
    projeto="ete-fap-${projeto:0:8}"
  fi
  for porta in 3443 3444 8025; do
    porta_em_uso "$porta" || continue
    # É este mesmo laboratório, que já estava ligado.
    if [[ -n "$projeto" && -n "$(docker ps -q --filter "publish=$porta" \
      --filter "label=com.docker.compose.project=$projeto")" ]]; then
      continue
    fi
    if [[ -n "$(docker ps -q --filter "publish=$porta" --filter 'name=ete-fap-')" ]]; then
      parar_com 'outra cópia do laboratório já está ligada.' \
        "Desligue com: docker stop \$(docker ps -q --filter name=ete-fap-)" \
        'Os dados dela continuam guardados. Depois cole o comando de novo.'
    fi
    parar_com "a porta $porta está ocupada por outro programa." \
      'Feche esse programa (ou reinicie o computador) e cole o comando de novo.'
  done
}

# Contas de demonstração, todas com a senha Demo@12345. Só neste banco local.
# Contas prontas para 5 alunos de cada turma (os outros 5 ficam livres para
# testar o Primeiro acesso) e três professores.
criar_contas() {
  bash scripts/fap-local.sh banco >/dev/null <<'SQL'
\set ON_ERROR_STOP on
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
}

mostrar_acessos() {
  local protocolo='http' aviso='sem certificado, com http:// na frente'
  if [[ "$(<tasks/fap-ghcr/modo)" != aula ]]; then
    protocolo='https'
    aviso='importe antes o certificado tasks/fap-ghcr/ca.pem no navegador'
  fi
  cat <<FIM

Alunos sem conta, para testar o Primeiro acesso
($protocolo://portal.ete.localhost:3444/cadastro). O link de confirmação chega na
caixa de e-mails do laboratório.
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

Logins prontos (senha de TODOS: Demo@12345)
  Aluno do Integrado:    aluno.9900301@eteconectada.invalid  (até 9900305)
  Aluno do Subsequente:  aluno.9900401@eteconectada.invalid  (até 9900405)
  Secretaria:            secretaria.demo@eteconectada.invalid
  Professores:           professor.demo@, professor2.demo@ e professor3.demo@eteconectada.invalid
                         (contas de equipe, com o acesso da secretaria)

Pasta do projeto: $PWD
  Desligar:      bash scripts/fap-local.sh parar
  Ligar de novo: bash scripts/fap-local.sh subir

PRONTO. Abra no Chrome, Edge ou Firefox ($aviso):
  Site:    $protocolo://site.ete.localhost:3443
  Portal:  $protocolo://portal.ete.localhost:3444/login
  E-mails: http://127.0.0.1:8025
FIM
}

# Tudo em função: com "curl ... | bash" nada roda se o download vier pela metade.
# Os comandos leem /dev/null para não consumirem o resto do script.
principal() {
  conferir_sistema
  conferir_docker
  entrar_na_pasta
  conferir_portas
  bash scripts/fap-local.sh subir </dev/null
  criar_contas
  mostrar_acessos
}

principal
