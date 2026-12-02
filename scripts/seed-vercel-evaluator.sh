#!/bin/sh
# Run as a one-off Vercel deployment build-command override on the evaluator project.
set -eu

test "${VERCEL_ENV:-}" = production
test "${NEXT_PUBLIC_EVALUATOR_ONLY:-}" = true
: "${SUPABASE_PROJECT_REF:?Connect the dedicated Supabase evaluator project}"
: "${POSTGRES_URL_NON_POOLING:?Configure the direct or session-pooler database URL}"

certificate="$(mktemp)"
trap 'rm -f "$certificate"' EXIT
curl --fail --silent --show-error --location --proto '=https' \
  https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt \
  --output "$certificate"
printf '%s  %s\n' 700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7 "$certificate" | sha256sum --check --status

export ALLOW_DEMO_SEED=true SUPABASE_EVALUATION_PROJECT_REF="$SUPABASE_PROJECT_REF"
export NODE_EXTRA_CA_CERTS="$certificate"
SUPABASE_DB_URL="$(node -e '
  try {
    const url = new URL(process.env.POSTGRES_URL_NON_POOLING)
    url.searchParams.set("sslmode", "verify-full")
    process.stdout.write(url.href)
  } catch { process.exit(1) }
')"
export SUPABASE_DB_URL
case "${1:-seed}" in
  seed) npm run seed:demo ;;
  verify) ;;
  reset-journey) npm run seed:demo -- --reset-journey ;;
  *) echo 'Use seed, verify, or reset-journey.' >&2; exit 1 ;;
esac
npm run verify:evaluator
