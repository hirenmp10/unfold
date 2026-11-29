import {spawnSync} from 'node:child_process'

function getHttpsOrigin(input) {
  try {
    const url=new URL(input)
    if (url.protocol==='https:' && url.hostname.includes('.') && url.pathname==='/' &&
      !url.search && !url.hash && !url.username && !url.password &&
      !/^[0-9.]+$/.test(url.hostname) && !url.hostname.endsWith('.localhost')) return url.origin
  } catch {}
}

const appOrigin=getHttpsOrigin(process.env.E2E_BASE_URL)
const apiOrigin=getHttpsOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL)
const ref=process.env.SUPABASE_EVALUATION_PROJECT_REF
if (!appOrigin || !ref || apiOrigin!==`https://${ref}.supabase.co` || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  console.error('Set E2E_BASE_URL to the canonical public HTTPS app origin and use the dedicated project reference, API URL and publishable key.')
  process.exitCode=1
} else {
  // The browser suite only needs the public configuration. Leave operator credentials out of its environment.
  const env={...process.env,E2E_BASE_URL:appOrigin,E2E_ASSERT_REALTIME:'true',E2E_EVALUATOR_ONLY:'true'}
  for (const variable of ['SUPABASE_DB_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ACCESS_TOKEN','VERCEL_TOKEN','GH_TOKEN','GITHUB_TOKEN']) {
    delete env[variable]
  }
  const result=spawnSync(process.execPath,['node_modules/@playwright/test/cli.js','test','--grep','@evaluator'],{stdio:'inherit',env})
  process.exitCode=result.status??1
}
