#!/usr/bin/env bash
# Teste de backup e restauração (card #20): conta os registros, faz o backup, simula a perda
# dos dados, restaura e confere se as contagens voltaram iguais.
# Usa o banco de TESTE (TEST_DATABASE_URL), nunca o banco principal.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] && set -a && . ./.env && set +a
export DATABASE_URL="${TEST_DATABASE_URL:?Defina TEST_DATABASE_URL}"
export PGOPTIONS='-c client_min_messages=warning'
TABELAS="propriedade usuario lote animal movimentacao_lote pesagem manejo_coletivo manejo"
contar() {
  for t in $TABELAS; do printf '%s=%s ' "$t" "$(psql "$DATABASE_URL" -Atc "SELECT COUNT(*) FROM $t")"; done
}
echo "1/5 Preparando o banco de teste com os dados fictícios..."
node scripts/db-setup.js >/dev/null
ANTES="$(contar)"; echo "    Antes:  $ANTES"
echo "2/5 Fazendo o backup..."
bash scripts/backup.sh | sed 's/^/    /'
ARQ="$(ls -1t backups/vaca-amarela-*.dump | head -1)"
echo "3/5 Simulando a perda dos dados (apagando todas as tabelas)..."
psql "$DATABASE_URL" -qc "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" >/dev/null
echo "    Após a perda: $(psql "$DATABASE_URL" -Atc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'") tabelas"
echo "4/5 Restaurando $ARQ..."
bash scripts/restaurar.sh "$ARQ" --sim | sed 's/^/    /'
DEPOIS="$(contar)"; echo "    Depois: $DEPOIS"
echo "5/5 Conferindo..."
if [[ "$ANTES" == "$DEPOIS" ]]; then echo "✔ Restauração conferida: todas as tabelas com a mesma quantidade de registros"; else echo "✘ Diferença após a restauração"; exit 1; fi
psql "$DATABASE_URL" -Atc "SELECT '    Login após restaurar: ' || CASE WHEN COUNT(*) = 2 THEN 'usuários e senhas (hash) preservados' ELSE 'FALHOU' END FROM usuario WHERE senha_hash LIKE '\$2%'"
