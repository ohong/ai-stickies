#!/usr/bin/env bash
# Full check for a pull request. Run it on the Mac mini; Vercel previews cover the Linux build.
set -euo pipefail
cd "$(dirname "$0")/.."
# Placeholders win over .env.local, so tests never reach a real project.
export CI=true NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=placeholder
export NEXT_PUBLIC_APP_URL=http://localhost:3000 NEXT_PUBLIC_EMAIL_SIGN_IN=link
export NEXT_PUBLIC_LINE_LIFF_ID=1234567890-Fixture
bunx tsc --noEmit
bun run lint
bun run test
bun run build
bun run test:e2e
