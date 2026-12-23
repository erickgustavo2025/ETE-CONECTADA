# shellcheck shell=bash
# Um teste de carga por vez em cada laboratório. Use com source.
#
# O teste de emissão troca o banco por uma cópia. Dois ao mesmo tempo poderiam
# descartar a cópia um do outro ou devolver o banco no meio do teste.

# O sistema solta a trava quando o processo termina, mesmo se for morto à força.
# Quem ficar em segundo plano precisa fechar o descritor com 9>&-, para não
# segurar a trava depois do teste.
lock_laboratory() {
  exec 9>> "$1"
  if ! flock --nonblock 9; then
    echo 'Já há um teste de carga neste laboratório. Espere terminar antes de começar outro.' >&2
    return 1
  fi
}
