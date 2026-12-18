#!/usr/bin/env bash
set -euo pipefail

umask 077

ROOT="${FLOWERSHOP_ROOT:-/opt/flowershop}"
DATA_DIR="${DATA_DIR:-${ROOT}/data}"
BACKUP_DIR="${BACKUP_DIR:-${ROOT}/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

if [[ ! -d "${DATA_DIR}" ]]; then
  echo "Data directory does not exist: ${DATA_DIR}" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"

timestamp="$(date +%Y%m%d-%H%M%S)"
archive="${BACKUP_DIR}/flowershop-${timestamp}.tar.gz"
temporary_archive="${archive}.tmp"

cleanup() {
  rm -f "${temporary_archive}"
}
trap cleanup EXIT

# The archive contains the entire data directory, including images and Excel files.
tar -czf "${temporary_archive}" \
  -C "$(dirname "${DATA_DIR}")" \
  "$(basename "${DATA_DIR}")"

# Verify the archive before replacing the final file.
tar -tzf "${temporary_archive}" >/dev/null

mv "${temporary_archive}" "${archive}"
trap - EXIT

find "${BACKUP_DIR}" \
  -maxdepth 1 \
  -type f \
  -name 'flowershop-*.tar.gz' \
  -mtime +"${RETENTION_DAYS}" \
  -delete

echo "Backup completed: ${archive}"
