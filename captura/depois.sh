#!/usr/bin/env bash
set -euo pipefail
raiz="$PWD"
instalador="$raiz/repo/scripts/instalar-demo.sh"
export HOME=/home/aluno
export GIT_CONFIG_GLOBAL=/home/runner/.gitconfig
cd /home/aluno/ETE-CONECTADA
bash scripts/fap-local.sh parar 2>&1 | tee "$raiz/saida/parar.txt"
bash scripts/fap-local.sh subir 2>&1 | tee "$raiz/saida/subir.txt"
(cd "$raiz/repo/captura" && HOME=/home/runner node telas.mjs conferir)

deve_parar() {
  local nome="$1" texto="$2" codigo=0
  bash <"$instalador" > "$raiz/saida/erro-$nome.txt" 2>&1 || codigo=$?
  cat "$raiz/saida/erro-$nome.txt"
  [[ "$codigo" == 1 ]] && grep -q "$texto" "$raiz/saida/erro-$nome.txt"
}

# Rodar de novo no mesmo lugar não reclama das próprias portas.
cd /home/aluno && bash <"$instalador" > "$raiz/saida/de-novo.txt" 2>&1
grep -q PRONTO "$raiz/saida/de-novo.txt"

mkdir -p /home/aluno/outra && cd /home/aluno/outra
deve_parar copia 'outra cópia do laboratório'
docker stop $(docker ps -q --filter name=ete-fap-) >/dev/null
python3 -m http.server 3444 --bind 127.0.0.1 >/dev/null 2>&1 &
servidor=$!
sleep 1
deve_parar porta 'porta 3444 está ocupada'
kill "$servidor"
sudo systemctl stop docker.socket docker
deve_parar desligado 'o Docker está desligado'
WSL_DISTRO_NAME=Ubuntu deve_parar fechado 'o Docker está fechado'
sudo systemctl start docker
echo 'Todos os casos conferidos.'
