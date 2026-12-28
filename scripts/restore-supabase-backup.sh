#!/usr/bin/env bash
# Restore the 27 Nov 2026 Supabase cluster backup into patterndraft-ai-restored.
#
# WHY THIS SCRIPT EXISTS: the backup (db_cluster-27-11-2026-06-19-00.backup.gz)
# lives in the owner's Dropbox. It cannot be downloaded from the agent sandbox
# (dropbox.com is not an allowed host there) and a cluster dump cannot be pumped
# through chat — so the owner runs this on their own machine.
#
# SECURITY: the backup contains a full database including auth password hashes.
# Keep it OUTSIDE any git repo (this script defaults to ~/backups), never commit
# it, and rotate the new project's DB password afterwards (Dashboard ->
# Project Settings -> Database -> Reset database password).
#
# PREREQUISITES: PostgreSQL client tools (pg_restore, psql), e.g.
#   macOS:  brew install libpq && brew link --force libpq
#   Debian/Ubuntu: sudo apt install postgresql-client
#   Windows: install PostgreSQL and use its bundled tools in Git Bash/WSL.
#
# USAGE:
#   1. Download the .backup.gz from Dropbox into ~/backups/ (create the folder).
#   2. Get the exact direct connection string from the Supabase dashboard:
#      patterndraft-ai-restored -> Connect -> Direct connection (Session pooler
#      on port 5432 also works). Export it:
#        export DATABASE_URL='postgresql://postgres.wdjqkbmubukplupssusw:<DB_PASSWORD>@aws-0-eu-west-2.pooler.supabase.com:5432/postgres'
#      (URL-encode the password if it ever contains specials.)
#   3. ./scripts/restore-supabase-backup.sh
#
# STRATEGY: restore the `public` schema by default. A Supabase db_cluster dump
# also carries auth/storage/realtime/vault roles and schemas that a fresh
# managed project already has (newer versions) — restoring those wholesale
# usually breaks the managed project. If you truly need auth users back, do it
# deliberately afterwards (export auth.users rows as data only), not blindly.
# Override with RESTORE_SCHEMAS="public storage" etc. if you know better.

set -uo pipefail

BACKUP_FILE="${BACKUP_FILE:-$HOME/backups/db_cluster-27-11-2026-06-19-00.backup.gz}"
RESTORE_SCHEMAS="${RESTORE_SCHEMAS:-public}"
NEW_REF="${NEW_REF:-wdjqkbmubukplupssusw}"

command -v pg_restore >/dev/null || { echo "ERROR: pg_restore not found. Install postgresql-client / libpq first."; exit 1; }
command -v psql >/dev/null || { echo "ERROR: psql not found. Install postgresql-client / libpq first."; exit 1; }
[ -f "$BACKUP_FILE" ] || { echo "ERROR: backup not found at $BACKUP_FILE — download it from Dropbox there first."; exit 1; }
[ -n "${DATABASE_URL:-}" ] || { echo "ERROR: export DATABASE_URL (dashboard -> patterndraft-ai-restored -> Connect) first."; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Supabase .backup.gz = gzip-compressed pg_dump custom-format archive.
if gzip -t "$BACKUP_FILE" 2>/dev/null; then
  echo "==> Decompressing $BACKUP_FILE"
  gzip -dc "$BACKUP_FILE" > "$WORK/db.backup"
else
  cp "$BACKUP_FILE" "$WORK/db.backup"
fi

echo "==> Archive contents (first 40 entries):"
pg_restore --list "$WORK/db.backup" 2>/dev/null | head -n 40 || {
  echo "ERROR: pg_restore cannot read the archive. If it is plain SQL instead, run:"
  echo "  gunzip -c \"$BACKUP_FILE\" | psql \"$DATABASE_URL\" -v ON_ERROR_STOP=0"
  exit 1
}

echo "==> Backup tables in public schema:"
pg_restore --list "$WORK/db.backup" 2>/dev/null | grep -E '; TABLE( DATA)? .* public ' || echo "(none matched — check the listing above)"

SCHEMA_ARGS=()
for s in $RESTORE_SCHEMAS; do SCHEMA_ARGS+=(--schema="$s"); done

echo "==> Restoring schemas: $RESTORE_SCHEMAS into project $NEW_REF"
echo "    (role/owner errors are expected against managed Supabase and are logged, not fatal)"
set +e
pg_restore --no-owner --no-privileges --disable-triggers \
  "${SCHEMA_ARGS[@]}" \
  --dbname="$DATABASE_URL" \
  "$WORK/db.backup" 2> "$WORK/restore.log"
rc=$?
set -e
echo "pg_restore exit code: $rc (non-zero is common on managed Supabase: role/extension/superuser statements)"
echo "--- restore log (errors) ---"; grep -iE 'error|failed' "$WORK/restore.log" | head -n 60 || true
cp "$WORK/restore.log" "$HOME/backups/restore-$NEW_REF.log" 2>/dev/null || true

echo "==> Verification: table counts in public schema of the new project:"
psql "$DATABASE_URL" -c "
  SELECT relname AS table, n_live_tup AS est_rows
  FROM pg_stat_user_tables ORDER BY relname;"
psql "$DATABASE_URL" -c "
  SELECT count(*) AS public_tables FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE';"

echo
echo "DONE. If public_tables > 0 and row estimates look sane, the app data is back."
echo "Next: (1) re-apply/verify RLS policies (dashboard SQL editor), (2) rotate the DB password,"
echo "(3) point PatternDraft's env at project $NEW_REF, (4) tell the agent 'restore verified'"
echo "    so docs/PROJECT-PLAN.md (D-16) and Linear IAN-96 can be updated."
