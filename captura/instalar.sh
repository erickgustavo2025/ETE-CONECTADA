#!/usr/bin/env bash
# Instala como uma pessoa nova, num terminal de verdade, e grava o que aparece.
set -euo pipefail
raiz="$PWD"
mkdir -p "$raiz/saida"
sudo mkdir -p /home/aluno && sudo chown "$(id -u):$(id -g)" /home/aluno
endereco='https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/demo-fap/scripts/instalar-demo.sh'
comando="curl -fsSL $endereco | bash"
if ! curl -fsSL "$endereco" | cmp -s - "$raiz/repo/scripts/instalar-demo.sh"; then
  echo 'demo-fap ainda não publicada: usando a cópia desta branch.'
  git clone -q --bare "$raiz/repo" "$raiz/origem.git"
  git -C "$raiz/origem.git" branch -f demo-fap "$(git -C "$raiz/repo" rev-parse HEAD)"
  git config --global url."file://$raiz/origem.git".insteadOf https://github.com/erickgustavo2025/ETE-CONECTADA.git
  comando="cat '$raiz/repo/scripts/instalar-demo.sh' | bash"
fi
echo "$comando" > "$raiz/saida/comando.txt"
cd /home/aluno
SECONDS=0
HOME=/home/aluno GIT_CONFIG_GLOBAL="$(eval echo ~runner)/.gitconfig" TERM=xterm-256color \
  script -q -e -f --log-out "$raiz/saida/instalacao.log" --log-timing "$raiz/saida/instalacao.tempos" \
  -c "stty cols 100 rows 30; $comando" </dev/null
echo "$SECONDS" > "$raiz/saida/segundos-instalacao.txt"
echo "Instalou em $SECONDS s."
grep -q 'PRONTO' "$raiz/saida/instalacao.log"
docker ps --format 'table {{.Names}}\t{{.Status}}' | tee "$raiz/saida/docker-ps.txt"
docker system df | tee "$raiz/saida/disco.txt"
docker stats --no-stream --format 'table {{.Name}}\t{{.MemUsage}}' | tee "$raiz/saida/memoria.txt"
