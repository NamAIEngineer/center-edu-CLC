#!/usr/bin/env bash
set -euo pipefail
umask 077

# Scheduled wrapper around backup.sh: take a consistent SQLite snapshot,
# compress it, and prune older snapshots beyond a retention count. Intended
# to be invoked by a systemd timer or cron, not run interactively.
#
# Required:
#   CENTER_EDU_DB          path to the live database (same var app.py reads)
#   CENTER_EDU_BACKUP_DIR  directory to store rotated backups
# Optional:
#   CENTER_EDU_BACKUP_KEEP number of most recent backups to retain (default 14)

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source_db="${CENTER_EDU_DB:-}"
backup_dir="${CENTER_EDU_BACKUP_DIR:-}"
keep="${CENTER_EDU_BACKUP_KEEP:-14}"

if [[ -z "$source_db" ]]; then
  echo "CENTER_EDU_DB is required" >&2
  exit 2
fi
if [[ -z "$backup_dir" ]]; then
  echo "CENTER_EDU_BACKUP_DIR is required" >&2
  exit 2
fi
if ! [[ "$keep" =~ ^[0-9]+$ ]] || [[ "$keep" -lt 1 ]]; then
  echo "CENTER_EDU_BACKUP_KEEP must be a positive integer" >&2
  exit 2
fi

mkdir -p "$backup_dir"
chmod 700 "$backup_dir"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
db_name="$(basename "$source_db")"
snapshot_path="${backup_dir}/${db_name}.${stamp}.backup"

CENTER_EDU_DB="$source_db" "${script_dir}/backup.sh" "$snapshot_path"

gzip -9 "$snapshot_path"
chmod 600 "${snapshot_path}.gz"

# Prune: keep only the $keep most recent *.gz snapshots for this db name.
existing=()
while IFS= read -r line; do
  existing+=("$line")
done < <(find "$backup_dir" -maxdepth 1 -type f -name "${db_name}.*.backup.gz" | sort)
total="${#existing[@]}"
if (( total > keep )); then
  to_delete=$(( total - keep ))
  for ((i = 0; i < to_delete; i++)); do
    rm -f -- "${existing[$i]}"
  done
fi

echo "${snapshot_path}.gz"
