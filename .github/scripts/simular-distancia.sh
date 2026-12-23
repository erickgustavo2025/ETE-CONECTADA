#!/usr/bin/env bash
# Atrasa as respostas do banco do laboratório, como se ele estivesse em outra cidade.
# Só nas máquinas do GitHub: mexe na rede do contêiner com sudo.
set -euo pipefail
distance="${1:-}"
if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
  echo 'A distância só pode ser simulada nas máquinas do GitHub.' >&2
  exit 2
fi
if [[ ! "$distance" =~ ^[0-9]{1,3}$ ]]; then
  echo 'Informe a distância em milissegundos, de 0 a 999.' >&2
  exit 2
fi
if ((10#$distance == 0)); then exit 0; fi

id="$(<tasks/fap-ghcr/id)"
[[ "$id" =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]]
pid="$(docker inspect --format '{{.State.Pid}}' "ete-fap-${id:0:8}-db-1")"
[[ "$pid" =~ ^[1-9][0-9]*$ ]]
if ! sudo modprobe sch_netem 2>/dev/null; then
  sudo apt-get install --yes --quiet "linux-modules-extra-$(uname -r)" >/dev/null
  sudo modprobe sch_netem
fi
sudo nsenter --target "$pid" --net tc qdisc replace dev eth0 root netem delay "${distance}ms"
echo "Banco do laboratório com $distance ms a mais por consulta."
