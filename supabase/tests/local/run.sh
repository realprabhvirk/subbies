#!/bin/bash
# Subbies: build a throwaway local Postgres 16, apply every migration in
# order (each twice, to prove it is idempotent), then run the SQL test files.
# Usage: bash supabase/tests/local/run.sh [test.sql ...]
# Needs the Postgres 16 server binaries (initdb, pg_ctl). Touches nothing
# outside a temp directory, and never connects to a real database.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d)"
PORT="${PG_PORT:-55432}"
RUN=""
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
if [ "$(id -u)" = 0 ]; then RUN="runuser -u postgres --"; chown -R postgres "$DIR"; else RUN=""; fi
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" start >/dev/null
P="psql -h $DIR -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
$P -f "$ROOT/supabase/tests/local/bootstrap.sql" >/dev/null
# Each migration is applied twice in a row, which proves it is idempotent on
# its own (a later migration may legitimately change what an earlier one
# created, so the whole set isn't re-run from the top).
for f in "$ROOT"/supabase/migrations/*.sql; do
  for pass in 1 2; do
    $P -f "$f" >/dev/null 2>"$DIR/err" || { echo "migration failed (pass $pass): $(basename "$f")"; cat "$DIR/err"; exit 1; }
  done
done
echo "migrations applied, each twice"
for t in "$@"; do
  out=$($P -At -f "$t" 2>&1) || { echo "$out" | tail -5; echo "FAILED: $(basename "$t")"; exit 1; }
  echo "$out" | tail -1
done
if [ "${PG_KEEP:-}" = 1 ]; then echo "kept: psql -h $DIR -p $PORT -U postgres"; trap - EXIT; fi
