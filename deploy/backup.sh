#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
f="backups/opd-$(date +%Y%m%d-%H%M).sql.gz"
docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines campus_opd' | gzip > "$f"
chmod 600 "$f"
ls -1t backups/opd-*.sql.gz | tail -n +15 | xargs -r rm --
echo "Backup written: $f"
