#!/usr/bin/env bash
# Restaura um backup gerado por scripts/backup.sh (card #20 – RNF07).
# ATENÇÃO: substitui os dados atuais do banco indicado em DATABASE_URL.
# Uso: bash scripts/restaurar.sh backups/vaca-amarela-AAAAMMDD-HHMM.dump [--sim]
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env && -z "${DATABASE_URL:-}" ]] && set -a && . ./.env && set +a
: "${DATABASE_URL:?Defina DATABASE_URL}"
ARQUIVO="${1:?Informe o arquivo de backup}"
[[ -f "$ARQUIVO" ]] || { echo "Arquivo não encontrado: $ARQUIVO"; exit 1; }
if [[ "${2:-}" != "--sim" ]]; then
  read -r -p "Os dados atuais serão substituídos pelo backup $ARQUIVO. Digite SIM para continuar: " resposta
  [[ "$resposta" == "SIM" ]] || { echo "Cancelado."; exit 1; }
fi
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --dbname="$DATABASE_URL" "$ARQUIVO"
echo "Backup restaurado: $ARQUIVO"
