#!/bin/bash
# Subbies: 0024 seat race. 20 parallel invites against a Business company
# (5 seats) that already has its owner: exactly 4 may succeed.
# Usage: PSQL="psql -h HOST -p PORT -U postgres -d DB" bash 0024_team_members_race.sh
# Run against a scratch database only. It creates and then deletes its own rows.
set -euo pipefail
P="${PSQL:?set PSQL to a psql command for a scratch database} -v ON_ERROR_STOP=1 -qAt"
OWNER=00000000-0000-4000-8000-000000000240
COMPANY=10000000-0000-4000-8000-000000000240
$P <<SQL >/dev/null
insert into auth.users (id, email) values ('$OWNER', 'race-owner@example.test') on conflict do nothing;
insert into public.companies (id, user_id, name) values ('$COMPANY', '$OWNER', 'Race Co') on conflict do nothing;
insert into public.subscriptions (company_id, plan, status) values ('$COMPANY', 'business', 'active') on conflict do nothing;
SQL
for i in $(seq 1 20); do
  ( $P -c "begin; set local role authenticated;
      set local request.jwt.claims = '{\"sub\":\"$OWNER\",\"role\":\"authenticated\"}';
      select public.create_company_invite('racer$i@example.test', 'member', encode(sha256(convert_to('race-$i', 'UTF8')), 'hex'));
      commit;" >/dev/null 2>&1 || true ) &
done
wait
INVITES=$($P -c "select count(*) from public.company_invites where company_id = '$COMPANY' and accepted_at is null and revoked_at is null")
MEMBERS=$($P -c "select count(*) from public.company_members where company_id = '$COMPANY'")
$P -c "delete from public.companies where id = '$COMPANY'; delete from auth.users where id = '$OWNER';" >/dev/null
echo "members=$MEMBERS open_invites=$INVITES (want members=1 open_invites=4)"
[ "$MEMBERS" = 1 ] && [ "$INVITES" = 4 ] && echo " 0024 race test: passed" || { echo " 0024 race test: FAILED"; exit 1; }
