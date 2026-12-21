#!/usr/bin/env bash
# Backup do banco do Vaca Amarela (card #20 – RNF07).
# Gera backups/vaca-amarela-AAAAMMDD-HHMM.dump (formato do pg_dump) e mantém os 14 mais recentes.
# Uso: bash scripts/backup.sh            (usa DATABASE_URL do arquivo .env)
#      DATABASE_URL="<outro banco>" bash scripts/backup.sh   (o valor informado tem prioridade sobre o .env)
# Agendamento diário no servidor (cron, 2h da manhã):
#   0 2 * * * cd /srv/vaca-amarela && bash scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
# O .env só é lido se DATABASE_URL não foi informada (senão o backup seria do banco errado).
[[ -f .env && -z "${DATABASE_URL:-}" ]] && set -a && . ./.env && set +a
: "${DATABASE_URL:?Defina DATABASE_URL}"
mkdir -p backups
ARQUIVO="backups/vaca-amarela-$(date +%Y%m%d-%H%M).dump"
pg_dump --format=custom --no-owner --no-privileges --file="$ARQUIVO" "$DATABASE_URL"
echo "Backup criado: $ARQUIVO ($(du -h "$ARQUIVO" | cut -f1))"
ls -1t backups/vaca-amarela-*.dump | tail -n +15 | xargs -r rm --
