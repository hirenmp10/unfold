#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ "${CODESPACES:-}" != true || -z "${CODESPACE_NAME:-}" || -z "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]]; then
  echo 'Start this launcher in a fresh personal GitHub Codespace.'
  exit 1
fi

for file in .env .env.local .env.production .env.production.local; do
  if [[ -e "$file" ]]; then
    echo 'Use a fresh checkout with no local or deployed environment files.'
    exit 1
  fi
done

docker info >/dev/null
export UNFOLD_PREVIEW_ORIGIN="https://${CODESPACE_NAME}-3400.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
export UNFOLD_PREVIEW_ACCESS_CODE
resume=false
verify_release=false
if [[ $# -eq 2 && ( "$1" == --resume || "$1" == --verify-release ) ]]; then
  resume=true
  if [[ "$1" == --verify-release ]]; then verify_release=true; fi
  state=$(realpath -e -- "$2")
  if [[ ! -O "$state" || "$(stat -c '%a' "$state")" != 700 ||
        ! -f "$state/preview-access.txt" || ! -f "$state/vapid.env" ||
        ! -f "$state/supabase.env" || ! -f "$state/synthetic-testers.json" || ! -f .next/BUILD_ID ]]; then
    echo 'Resume requires the original private preview directory and an existing build.'
    exit 1
  fi
  npx --no-install supabase status >/dev/null
  UNFOLD_PREVIEW_ACCESS_CODE=$(<"$state/preview-access.txt")
elif [[ $# -eq 0 ]]; then
  state=$(mktemp -d "${TMPDIR:-/tmp}/unfold-device-preview.XXXXXXXX")
  UNFOLD_PREVIEW_ACCESS_CODE=$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))")
  printf '%s\n' "$UNFOLD_PREVIEW_ACCESS_CODE" > "$state/preview-access.txt"
  npm ci
  if npx supabase status >/dev/null 2>&1; then
    echo 'A local Supabase stack already exists. Use a fresh Codespace for this preview.'
    exit 1
  fi
  npx supabase start -x imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta,studio
  npx supabase status -o env > "$state/supabase.env"
else
  echo 'Usage: start-protected-preview.sh [--resume|--verify-release PRIVATE_PREVIEW_DIRECTORY]'
  exit 1
fi
# Reuse only the connection generated for this Codespace's isolated stack.
source "$state/supabase.env"
if [[ "$API_URL" != 'http://127.0.0.1:54321' && "$API_URL" != 'http://localhost:54321' ]]; then
  echo 'Unexpected Supabase endpoint. It must use the new loopback stack.'
  exit 1
fi
if [[ "$DB_URL" != postgresql://*@127.0.0.1:54322/postgres && "$DB_URL" != postgresql://*@localhost:54322/postgres ]]; then
  echo 'Unexpected database endpoint. It must use the new loopback stack.'
  exit 1
fi

export NEXT_PUBLIC_SUPABASE_URL="$API_URL" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="${PUBLISHABLE_KEY:-${ANON_KEY}}"
export SUPABASE_SERVICE_ROLE_KEY="${SECRET_KEY:-${SERVICE_ROLE_KEY}}" SUPABASE_DB_URL="$DB_URL"
export APP_ORIGIN=http://localhost:3000 NEXT_PUBLIC_UNFOLD_BETA=true NEXT_PUBLIC_ENABLE_DEMO=false NEXT_PUBLIC_EVALUATOR_ONLY=false
export BETA_REGISTRATION_MODE=invite_only BETA_PUBLIC_REGISTRATION_APPROVED=false BETA_GOOGLE_ENABLED=false
if [[ -n "${GEMINI_API_KEY:-}" && "${BETA_AI_NO_BILLING:-}" == true ]]; then
  export BETA_AI_PROVIDER=gemini GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.1-flash-lite}"
else
  export BETA_AI_PROVIDER= BETA_AI_NO_BILLING=false GEMINI_API_KEY= GEMINI_MODEL=
fi
export BETA_INVITE_MAIL_ENABLED=false BETA_SMTP_CONFIGURED=false BETA_TURNSTILE_SITE_KEY= BETA_TURNSTILE_SECRET_KEY=
export PUSH_VAPID_SUBJECT="$UNFOLD_PREVIEW_ORIGIN" PUSH_VAPID_PUBLIC_KEY PUSH_VAPID_PRIVATE_KEY
if [[ "$resume" == false ]]; then
  node --input-type=commonjs -e "const {publicKey,privateKey}=require('web-push').generateVAPIDKeys(); process.stdout.write('PUSH_VAPID_PUBLIC_KEY='+publicKey+'\\nPUSH_VAPID_PRIVATE_KEY='+privateKey+'\\n')" > "$state/vapid.env"
fi
source "$state/vapid.env"

if [[ "$resume" == false ]]; then
  node --import tsx scripts/bootstrap-beta.ts synthetic-owner@example.com "$state/synthetic-owner-invite.txt"
  npm run build
elif [[ "$verify_release" == true ]]; then
  npm ci
  npm run build
  printf 'Built candidate %s\n' "$(git rev-parse HEAD)"
fi
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 > "$state/application.log" 2>&1 &
app=$!
trap 'kill "$app" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
  if curl --silent --fail --output /dev/null http://localhost:3000/login; then break; fi
  sleep 1
done
curl --silent --fail --output /dev/null http://localhost:3000/login
if [[ "$resume" == false ]]; then
  node scripts/seed-protected-preview.mjs "$state"
fi
printf 'Private preview setup files are in %s\n' "$state"
printf 'HTTPS origin after port 3400 is forwarded by Codespaces: %s\n' "$UNFOLD_PREVIEW_ORIGIN"
if [[ "$verify_release" == false ]]; then
  node scripts/protected-preview.mjs
else
  node scripts/protected-preview.mjs &
  gateway=$!
  trap 'kill "$gateway" "$app" 2>/dev/null || true' EXIT
  for attempt in {1..15}; do
    if curl --silent --fail --output /dev/null --header "Host: ${UNFOLD_PREVIEW_ORIGIN#https://}" http://localhost:3400/__preview-access; then break; fi
    sleep 1
  done
  node scripts/verify-protected-preview.mjs "$state"
  wait "$gateway"
fi
