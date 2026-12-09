#!/bin/sh
# Início leve, pensado também para Termux/Android.
# Temporários ficam em ./tmp (o /tmp do Android nem sempre é gravável).
cd "$(dirname "$0")" || exit 1
mkdir -p tmp
export TMPDIR="$PWD/tmp"
while true; do
  node index.js "$@"
  codigo=$?
  # 75 = .reiniciar ou .atualizar pelo WhatsApp: sobe de novo sozinho.
  if [ "$codigo" -ne 75 ]; then
    exit "$codigo"
  fi
  echo "Haru reiniciando..."
  sleep 1
done
