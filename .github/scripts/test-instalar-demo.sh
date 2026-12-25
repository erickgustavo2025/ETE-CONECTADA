#!/usr/bin/env bash
# Confere os avisos de scripts/instalar-demo.sh com um Docker falso e um projeto
# falso, sem subir nada. Uso: bash .github/scripts/test-instalar-demo.sh
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
instalador="$PWD/scripts/instalar-demo.sh"
raiz="$(mktemp -d)"
ouvinte=''
trap '[[ -z "$ouvinte" ]] || kill "$ouvinte" 2>/dev/null; rm -rf -- "$raiz"' EXIT

# Projeto falso, no lugar do GitHub, com as branches main e demo-fap.
origem="$raiz/origem"
git init -q -b main "$origem"
(
  cd "$origem"
  git config user.name teste
  git config user.email teste@example.invalid
  mkdir scripts
  cat > scripts/fap-local.sh <<'SH'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == banco ]]; then cat > contas.sql; exit; fi
mkdir -p tasks/fap-ghcr
echo 12345678-0000 > tasks/fap-ghcr/id
echo "${ETE_FAP_MODO:-aula}" > tasks/fap-ghcr/modo
echo "subiu em $PWD"
SH
  git add . && git commit -qm main
  git switch -qc demo-fap
  echo marcador > .branch-demonstracao
  git add . && git commit -qm demo
)
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0="url.file://$origem.insteadOf"
export GIT_CONFIG_VALUE_0='https://github.com/erickgustavo2025/ETE-CONECTADA.git'

mkdir "$raiz/bin"
cat > "$raiz/bin/docker" <<'SH'
#!/usr/bin/env bash
case "$1" in
  --version) [[ "${FALSO_DOCKER:-}" != ausente ]] ;;
  info)
    case "${FALSO_DOCKER:-}" in
      fechado) echo 'Cannot connect to the Docker daemon' >&2; exit 1 ;;
      permissao) echo 'permission denied while trying to connect' >&2; exit 1 ;;
      *) echo 29.0.0 ;;
    esac ;;
  compose) echo "${FALSO_COMPOSE:-v2.40.0}" ;;
  ps)
    # FALSO_PROJETO é o projeto Compose que está usando as portas.
    [[ -n "${FALSO_PROJETO:-}" ]] || exit 0
    for item in "$@"; do
      case "$item" in
        label=*) [[ "$item" == "label=com.docker.compose.project=$FALSO_PROJETO" ]] || exit 0 ;;
        name=*) [[ "$FALSO_PROJETO" == *"${item#name=}"* ]] || exit 0 ;;
      esac
    done
    echo abc123 ;;
esac
SH
cat > "$raiz/bin/uname" <<'SH'
#!/usr/bin/env bash
echo "${FALSO_UNAME:-Linux}"
SH
chmod +x "$raiz/bin/"*

total=0
# caso "nome" pasta esperado(0|1) "texto que precisa aparecer" [VAR=valor ...]
caso() {
  local nome="$1" pasta="$2" esperado="$3" texto="$4" saida codigo=0
  shift 4
  mkdir -p "$pasta"
  saida="$(cd "$pasta" && env -u WSL_DISTRO_NAME PATH="$raiz/bin:$PATH" "$@" bash <"$instalador" 2>&1)" || codigo=$?
  if [[ "$codigo" != "$esperado" || "$saida" != *"$texto"* ]]; then
    printf 'FALHOU: %s (código %s, esperado %s)\n%s\n' "$nome" "$codigo" "$esperado" "$saida" >&2
    exit 1
  fi
  total=$((total + 1))
  echo "ok: $nome"
}

caso 'Git Bash' "$raiz/a" 1 'Git Bash' FALSO_UNAME=MINGW64_NT-10.0
caso 'WSL sem integração' "$raiz/a" 1 'WSL integration' FALSO_DOCKER=ausente WSL_DISTRO_NAME=Ubuntu
caso 'Docker ausente no Linux' "$raiz/a" 1 'não está instalado' FALSO_DOCKER=ausente
caso 'Docker fechado no WSL' "$raiz/a" 1 'Engine running' FALSO_DOCKER=fechado WSL_DISTRO_NAME=Ubuntu
caso 'Docker desligado no Linux' "$raiz/a" 1 'systemctl start docker' FALSO_DOCKER=fechado
caso 'sem permissão' "$raiz/a" 1 'usermod -aG docker' FALSO_DOCKER=permissao
caso 'motor Docker VMM no WSL' "$raiz/a" 1 'escolha WSL 2' WSL_DISTRO_NAME=Ubuntu ETE_DEMO_SOQUETE=/nao/existe
caso 'Compose antigo' "$raiz/a" 1 'antigo (2.20.2)' FALSO_COMPOSE=2.20.2
[[ ! -e "$raiz/a/ETE-CONECTADA" ]] || { echo 'baixou antes de conferir' >&2; exit 1; }

caso 'instalação do zero' "$raiz/b" 0 'Portal:  http://portal.ete.localhost:3444/login'
grep -q 'ON_ERROR_STOP' "$raiz/b/ETE-CONECTADA/contas.sql"
caso 'rodar de novo' "$raiz/b" 0 "subiu em $raiz/b/ETE-CONECTADA"
caso 'rodar dentro da pasta' "$raiz/b/ETE-CONECTADA" 0 "subiu em $raiz/b/ETE-CONECTADA"
caso 'laboratório já ligado' "$raiz/b" 0 'PRONTO' FALSO_PROJETO=ete-fap-12345678

git clone -q -b main "$GIT_CONFIG_VALUE_0" "$raiz/c/ETE-CONECTADA"
caso 'pasta da main ao lado' "$raiz/c" 0 "subiu em $raiz/c/ETE-CONECTADA-demo"
caso 'dentro da pasta da main' "$raiz/c/ETE-CONECTADA" 0 "subiu em $raiz/c/ETE-CONECTADA-demo"
[[ -z "$(git -C "$raiz/c/ETE-CONECTADA" status --porcelain)" ]]

python3 -c 'import socket, sys; socket.socket(socket.AF_UNIX).bind(sys.argv[1])' "$raiz/soquete"
caso 'instalação do zero no WSL' "$raiz/w" 0 'PRONTO' WSL_DISTRO_NAME=Ubuntu ETE_DEMO_SOQUETE="$raiz/soquete"

mkdir -p "$raiz/d/ETE-CONECTADA" "$raiz/d/ETE-CONECTADA-demo"
caso 'download pela metade' "$raiz/d" 1 'incompleta'
caso 'modo com certificado' "$raiz/e" 0 'https://portal.ete.localhost:3444/login' ETE_FAP_MODO=https
caso 'outra cópia ligada' "$raiz/f" 1 'outra cópia do laboratório' FALSO_PROJETO=ete-fap-99999999
caso 'porta de outro contêiner' "$raiz/f" 1 'porta 3443 está ocupada' FALSO_PROJETO=outro

python3 -c '
import socket, time
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("127.0.0.1", 8025)); s.listen(); time.sleep(60)' &
ouvinte=$!
sleep 1
caso 'porta de outro programa' "$raiz/f" 1 'porta 8025 está ocupada'

echo "$total casos conferidos."
