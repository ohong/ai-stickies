#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# supabase status writes a shell-compatible env file for this checkout's local stack.
eval "$(supabase status -o env | sed -n -E '/^(API_URL|DB_URL|ANON_KEY|SERVICE_ROLE_KEY)=/p')"
[[ "$API_URL" == http://127.0.0.1:55341 ]]
export NEXT_PUBLIC_SUPABASE_URL="$API_URL" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$ANON_KEY" SUPABASE_SECRET_KEY="$SERVICE_ROLE_KEY"
export IMAGE_PROVIDER=runway RUNWAY_API_KEY=local-fixture RUNWAY_IMAGE_ROUTER_ID=local-router RUNWAY_IMAGE_ROUTER_SLUG=local-router
export CRON_SECRET=local-fixture-cron FIREWORKS_API_KEY='' STRIPE_SECRET_KEY=sk_test_local_fixture STRIPE_WEBHOOK_SECRET=whsec_local_fixture
export NEXT_PUBLIC_EMAIL_SIGN_IN=code STRIPE_STICKER_PACK_PRICE_ID='' NEXT_PUBLIC_LINE_LIFF_ID=1234567890-Fixture
export NEXT_PUBLIC_APP_URL=http://localhost:34681 LIVE_E2E_URL=http://localhost:34681 NEXT_TELEMETRY_DISABLED=1
STRIPE_SUPPORT_EMAIL=support@example.com bun scripts/verify-setup.ts --line --payments
if curl -fsS "$LIVE_E2E_URL" >/dev/null 2>&1; then echo 'Local verification port is occupied' >&2; exit 1; fi
log=$(mktemp)
fixture_dir=$(mktemp -d)
export STRIPE_FIXTURE_SOCKET="$fixture_dir/stripe.sock"
NODE_OPTIONS="--require=./scripts/fixtures/providers-local.cjs" node node_modules/next/dist/bin/next dev --port 34681 >"$log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; rm -f "$STRIPE_FIXTURE_SOCKET"; rmdir "$fixture_dir"' EXIT
for ((i=0; i<90; i++)); do
  if curl -fsS "$LIVE_E2E_URL/terms" >/dev/null 2>&1; then break; fi
  kill -0 "$server" || { tail -15 "$log"; exit 1; }
  sleep 1
done
if ! LOCAL_FIXTURE_DB_URL="$DB_URL" bun scripts/verify-live-release.ts; then
  echo "Local server log: $log"
  # Surface server-side errors on disposable runners without dumping headers or URLs.
  grep -Ei 'checkout failed|webhook failed|Error:|^ *(code|message):|POST /api/[^? ]+ 5[0-9][0-9]' "$log" \
    | sed -E 's@https?[^ ]+@<url>@g; s/[A-Za-z0-9_.-]{32,}/<redacted>/g' | tail -25 || true
  exit 1
fi
