#!/bin/sh
# Início leve, pensado também para Termux/Android.
# Temporários ficam em ./tmp (o /tmp do Android nem sempre é gravável).
cd "$(dirname "$0")" || exit 1
mkdir -p tmp
export TMPDIR="$PWD/tmp"
exec node index.js "$@"
