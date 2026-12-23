# Local migration tests

`run.sh` builds a throwaway Postgres 16 in a temp directory, loads
`bootstrap.sql` (a minimal Supabase stand-in: API roles, `auth.users` and
`auth.uid()`, the storage tables and policies need, and the five tables that
were created by hand before `supabase/migrations/` existed), applies every
migration in order (each one twice, to prove it is idempotent), then runs the
SQL test files you pass it.

```bash
bash supabase/tests/local/run.sh supabase/tests/0027_audit_integrity_and_plan_enforcement.sql
```

It never connects to a real database. `PG_KEEP=1` leaves the server running and
prints how to connect, for poking around. Needs the Postgres 16 server binaries
(`PG_BIN` to point elsewhere).
