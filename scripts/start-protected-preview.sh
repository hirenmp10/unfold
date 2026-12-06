#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ "${CODESPACES:-}" != true || ! "${CODESPACE_NAME:-}" =~ ^[a-z0-9-]+$ ||
      "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" != app.github.dev ||
      $# -gt 1 || ( $# == 1 && "$1" != --verify-release ) ]]; then
  echo 'Run this command from your UNFOLD Codespace with no arguments or --verify-release.'
  exit 1
fi
cd "$(git rev-parse --show-toplevel)"
for file in .env .env.local .env.production .env.production.local; do
  if [[ -e "$file" ]]; then
    echo 'Remove conflicting environment files from this preview checkout before starting.'
    exit 1
  fi
done
docker info >/dev/null
state="$PWD/.unfold-preview"
git check-ignore -q -- "$state/" || { echo 'The private preview directory must be ignored by Git.'; exit 1; }
[[ ! -L "$state" ]] || { echo 'The preview directory cannot be a symlink.'; exit 1; }
mkdir -p -m 700 -- "$state"
[[ -O "$state" && "$(stat -c '%a' "$state")" == 700 ]] || { echo 'The preview directory must be owner-only.'; exit 1; }
owned_file() { [[ -f "$1" && ! -L "$1" && -O "$1" && "$(stat -c '%h' -- "$1")" == 1 ]]; }
private_file() { owned_file "$1" && [[ "$(stat -c '%a' -- "$1")" == 600 ]]; }
secure_file() {
  owned_file "$1" && chmod 600 -- "$1" && private_file "$1"
}
atomic_write() {
  local temporary
  temporary=$(mktemp -- "$state/.write.XXXXXXXX")
  if ! cat > "$temporary" || ! secure_file "$temporary" || ! mv -fT -- "$temporary" "$1"; then
    rm -f -- "$temporary"
    return 1
  fi
  private_file "$1"
}
for file in backend supabase.env preview-access.txt vapid.env synthetic-administrator.json synthetic-testers.json build-receipt launcher-phase launcher.lock; do
  if [[ -e "$state/$file" || -L "$state/$file" ]]; then
    secure_file "$state/$file" || { printf 'Unsafe preview state file: %s\n' "$file"; exit 1; }
  fi
done
verify_only=false
if [[ "${1:-}" == --verify-release ]]; then
  verify_only=true
  for file in backend supabase.env preview-access.txt vapid.env synthetic-administrator.json synthetic-testers.json; do
    private_file "$state/$file" || { echo 'The existing private preview state is incomplete.'; exit 1; }
  done
  [[ -s .next/BUILD_ID && -f node_modules/next/dist/bin/next ]] ||
    { echo 'The existing preview build or dependencies are missing.'; exit 1; }
  # This first persistent launcher predates the build receipt. Only that exact
  # revision is supported as the receipt-less baseline for existing previews.
  build_commit=d200122669cb7abf752867a8e9c60b98623b1507
  if private_file "$state/build-receipt"; then
    mapfile -t receipt < "$state/build-receipt"
    build_commit="${receipt[0]:-}"
    [[ "${receipt[1]:-}" == "$(<.next/BUILD_ID)" ]] || { echo 'The existing build receipt does not match.'; exit 1; }
  fi
  if [[ ! "$build_commit" =~ ^[a-f0-9]{40}$ || -n "$(git status --porcelain)" ]] ||
     ! git diff --quiet "$build_commit" HEAD -- . \
       ':(exclude)docs' ':(exclude).github' \
       ':(exclude)scripts/start-protected-preview.sh' ':(exclude)scripts/protected-preview.mjs' \
       ':(exclude)scripts/verify-protected-preview.mjs' ':(exclude)scripts/preview-forwarding.mjs' \
       ':(exclude)scripts/preview-realtime.mjs' ':(exclude)scripts/seed-protected-preview.mjs' \
       ':(exclude)tests/integration/preview-forwarding.test.mjs'; then
    echo 'Source differs from the existing preview build. A new build is required.'
    exit 1
  fi
fi
export UNFOLD_PREVIEW_ORIGIN="https://${CODESPACE_NAME}-3400.app.github.dev"
if [[ ! -f "$state/launcher.lock" ]]; then (set -o noclobber; : > "$state/launcher.lock") 2>/dev/null || true; fi
secure_file "$state/launcher.lock"
exec 9<>"$state/launcher.lock"
if flock -n 9; then
  node scripts/stop-preview-gateway.mjs
else
  [[ -f "$state/launcher-phase" && "$(cat "$state/launcher-phase")" == ready ]] ||
    { echo 'Another preview launcher is still starting or verifying.'; exit 1; }
  node scripts/stop-preview-gateway.mjs
  flock -w 10 9 || { echo 'The previous preview launcher has not exited yet.'; exit 1; }
fi
printf 'starting\n' | atomic_write "$state/launcher-phase"

# Import only complete, private legacy state on the first successful upgrade.
if [[ ! -f "$state/backend" ]]; then
  shopt -s nullglob
  for old in "${TMPDIR:-/tmp}"/unfold-device-preview.* /tmp/unfold-device-preview.*; do
    [[ -d "$old" && ! -L "$old" && -O "$old" && "$(stat -c '%a' "$old")" == 700 ]] || continue
    for file in preview-access.txt vapid.env synthetic-administrator.json synthetic-testers.json; do
      private_file "$old/$file" || continue 2
    done
    for file in preview-access.txt vapid.env synthetic-administrator.json synthetic-testers.json; do
      atomic_write "$state/$file" < "$old/$file"
    done
    printf 'legacy\n' | atomic_write "$state/backend"
    echo 'Recovered the previous private preview state.'
    break
  done
fi
if [[ ! -f "$state/backend" ]]; then
  printf 'isolated\n' | atomic_write "$state/backend"
  echo 'Legacy preview state is unavailable. Using an independent synthetic stack.'
fi
mode=$(<"$state/backend")
case "$mode" in
  legacy) api_port=54321; db_port=54322; workdir="$PWD" ;;
  isolated) api_port=55471; db_port=55472; workdir="$state/stack" ;;
  *) echo 'Invalid preview backend marker.'; exit 1 ;;
esac
if [[ "$mode" == isolated && "$verify_only" == false ]]; then
  mkdir -p -m 700 "$workdir/supabase"
  sed -e 's/^project_id = .*/project_id = "unfold-device-preview"/' \
    -e 's/^port = 54321/port = 55471/' -e 's/^port = 54322/port = 55472/' \
    -e 's/^port = 54324/port = 55474/' supabase/config.toml > "$workdir/supabase/config.toml"
  cp -R supabase/migrations supabase/templates "$workdir/supabase/"
fi

if [[ "$verify_only" == false ]]; then npm ci; fi
cli() { npx --no-install supabase --workdir "$workdir" "$@"; }
if ! cli status > /dev/null 2>&1; then
  if [[ "$verify_only" == true ]]; then
    project_id=unfold-device-preview
    if [[ "$mode" == legacy ]]; then
      project_id=$(sed -n 's/^project_id = "\([^"]*\)"$/\1/p' supabase/config.toml)
    fi
    [[ -n "$project_id" ]] && docker volume inspect "supabase_db_$project_id" >/dev/null 2>&1 ||
      { echo 'The existing isolated database volume is unavailable.'; exit 1; }
  fi
  atomic_write "$state/supabase-start.log" </dev/null
  cli start -x imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta,studio > "$state/supabase-start.log" 2>&1 ||
    { echo 'The isolated Supabase stack could not start. Inspect the private supabase-start.log.'; exit 1; }
fi
stack_settings=$(cli status -o env)
# Extract only the local CLI values. The output is never interpreted as shell code.
setting() {
  sed -n -e "s/^$1=\(\"\)\{0,1\}\([^\"]*\)\(\"\)\{0,1\}$/\2/p" <<< "$stack_settings"
}
API_URL=$(setting API_URL)
DB_URL=$(setting DB_URL)
if [[ "$API_URL" != "http://127.0.0.1:$api_port" && "$API_URL" != "http://localhost:$api_port" ]] ||
   [[ "$DB_URL" != postgresql://*@127.0.0.1:"$db_port"/postgres && "$DB_URL" != postgresql://*@localhost:"$db_port"/postgres ]]; then
  echo 'The database and API must belong to the expected local preview stack.'
  exit 1
fi
publishable=$(setting PUBLISHABLE_KEY)
secret=$(setting SECRET_KEY)
export NEXT_PUBLIC_SUPABASE_URL="$API_URL" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="${publishable:-$(setting ANON_KEY)}"
export SUPABASE_SERVICE_ROLE_KEY="${secret:-$(setting SERVICE_ROLE_KEY)}" SUPABASE_DB_URL="$DB_URL"
printf '%s\n' "$stack_settings" | atomic_write "$state/supabase.env"
unset stack_settings
# Check the existing database before applying incremental migrations.
node --input-type=module -e '
  import pg from "pg";
  const db=new pg.Client({connectionString:process.env.SUPABASE_DB_URL});
  await db.connect();
  try {
    const {rows:[row]}=await db.query("select count(*)::int as outsiders from auth.users where email is null or email not like $1", ["%@example.com"]);
    if(row.outsiders) throw new Error("Preview stack contains a non-fictional identity.");
  } finally { await db.end(); }
'
if [[ "$verify_only" == false ]]; then
  atomic_write "$state/migrations.log" </dev/null
  cli migration up --local > "$state/migrations.log" 2>&1 ||
    { echo 'The local preview migrations failed. Inspect the private migrations.log.'; exit 1; }
fi

if ! private_file "$state/preview-access.txt"; then
  node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64url"))' | atomic_write "$state/preview-access.txt"
fi
if ! private_file "$state/vapid.env"; then
  node -e 'const k=require("web-push").generateVAPIDKeys();console.log("PUSH_VAPID_PUBLIC_KEY="+k.publicKey+"\nPUSH_VAPID_PRIVATE_KEY="+k.privateKey)' | atomic_write "$state/vapid.env"
fi
export UNFOLD_PREVIEW_ACCESS_CODE
UNFOLD_PREVIEW_ACCESS_CODE=$(<"$state/preview-access.txt")
export UNFOLD_PREVIEW_API_PORT="$api_port"
export APP_ORIGIN=http://localhost:3000 NEXT_PUBLIC_UNFOLD_BETA=true NEXT_PUBLIC_ENABLE_DEMO=false NEXT_PUBLIC_EVALUATOR_ONLY=false
export BETA_REGISTRATION_MODE=invite_only BETA_PUBLIC_REGISTRATION_APPROVED=false BETA_GOOGLE_ENABLED=false
if [[ -n "${GEMINI_API_KEY:-}" && "${BETA_AI_NO_BILLING:-}" == true ]]; then
  export BETA_AI_PROVIDER=gemini GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.1-flash-lite}"
else
  export BETA_AI_PROVIDER= BETA_AI_NO_BILLING=false GEMINI_API_KEY= GEMINI_MODEL=
fi
export BETA_INVITE_MAIL_ENABLED=false BETA_SMTP_CONFIGURED=false BETA_TURNSTILE_SITE_KEY= BETA_TURNSTILE_SECRET_KEY=
export PUSH_VAPID_SUBJECT="$UNFOLD_PREVIEW_ORIGIN" PUSH_VAPID_PUBLIC_KEY PUSH_VAPID_PRIVATE_KEY
PUSH_VAPID_PUBLIC_KEY=$(sed -n 's/^PUSH_VAPID_PUBLIC_KEY=//p' "$state/vapid.env")
PUSH_VAPID_PRIVATE_KEY=$(sed -n 's/^PUSH_VAPID_PRIVATE_KEY=//p' "$state/vapid.env")

if [[ "$verify_only" == true ]]; then
  printf 'Reusing the preview build from %s\n' "$build_commit"
else
  npm run build
  build_commit=$(git rev-parse HEAD)
  printf 'Built candidate %s\n' "$build_commit"
fi
printf '%s\n%s\n' "$build_commit" "$(<.next/BUILD_ID)" | atomic_write "$state/build-receipt"
printf 'Verification tooling %s\n' "$(git rev-parse HEAD)"
app= gateway=
trap 'if [[ -n "$gateway" ]]; then kill "$gateway" 2>/dev/null || true; fi; if [[ -n "$app" ]]; then kill "$app" 2>/dev/null || true; fi' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
for file in application.log gateway.log verification.log; do
  atomic_write "$state/$file" </dev/null
done
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 > "$state/application.log" 2>&1 &
app=$!
ready() {
  for attempt in {1..30}; do
    kill -0 "$1" 2>/dev/null || return 1
    if curl --silent --fail --max-time 2 --output /dev/null "${@:2}"; then return 0; fi
    sleep 1
  done
  return 1
}
ready "$app" http://localhost:3000/login || { echo 'The preview application could not start.'; exit 1; }
if [[ "$verify_only" == false ]]; then node scripts/seed-protected-preview.mjs "$state"; fi
node scripts/protected-preview.mjs > "$state/gateway.log" 2>&1 &
gateway=$!
ready "$gateway" --header "Host: ${UNFOLD_PREVIEW_ORIGIN#https://}" http://localhost:3400/__preview-access ||
  { echo 'The protected gateway could not start.'; exit 1; }
printf 'Private preview files are in %s\n' "$state"
printf 'Protected preview %s\n' "$UNFOLD_PREVIEW_ORIGIN"
node scripts/verify-protected-preview.mjs "$state" 2>&1 | tee "$state/verification.log"
private_file "$state/verification.log"
printf 'ready\n' | atomic_write "$state/launcher-phase"
wait "$gateway"
