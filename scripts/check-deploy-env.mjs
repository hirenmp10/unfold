function origin(value, name, hosted, issues) {
  try {
    const url = new URL(value)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || (hosted && local)) {
      throw new Error()
    }
    return url
  } catch {
    issues.push(`${name} must be an absolute ${hosted ? 'HTTPS ' : ''}origin with no path or credentials.`)
  }
}

function roleOf(key) {
  try {
    const parts = key.split('.')
    if (parts.length === 3) return JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role
  } catch {}
}

export function deploymentIssues(env, hosted) {
  const issues = []
  const app = origin(env.APP_ORIGIN, 'APP_ORIGIN', hosted, issues)
  const supabase = origin(env.NEXT_PUBLIC_SUPABASE_URL, 'NEXT_PUBLIC_SUPABASE_URL', hosted, issues)
  if (app && supabase && app.origin === supabase.origin) {
    issues.push('APP_ORIGIN and NEXT_PUBLIC_SUPABASE_URL must point to separate services.')
  }
  const publicKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
  const privateKey = env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey) && roleOf(publicKey) !== 'anon') {
    issues.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a publishable key or legacy anon key.')
  }
  if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(privateKey) && roleOf(privateKey) !== 'service_role') {
    issues.push('SUPABASE_SERVICE_ROLE_KEY must be a server-only secret or legacy service_role key.')
  }
  if (env.NEXT_PUBLIC_UNFOLD_BETA === 'true') {
    if (env.NEXT_PUBLIC_ENABLE_DEMO !== 'false' || env.NEXT_PUBLIC_EVALUATOR_ONLY === 'true') {
      issues.push('The beta must turn off the evaluator and demo entry points.')
    }
    const ref=env.SUPABASE_BETA_PROJECT_REF
    if (hosted && (!ref || !/^[a-z0-9]{20}$/.test(ref) || ref==='psjxbupmotlqzqqqysso' ||
        supabase?.origin!==`https://${ref}.supabase.co` || app?.hostname==='unfold-azure-one.vercel.app')) {
      issues.push('Deploy the beta to an independent origin and Supabase project.')
    }
    if (env.BETA_AI_PROVIDER && (env.BETA_AI_PROVIDER!=='gemini' || env.BETA_AI_NO_BILLING!=='true' ||
        !env.GEMINI_API_KEY || !['gemini-3.1-flash-lite','gemini-2.5-flash-lite'].includes(env.GEMINI_MODEL))) {
      issues.push('Live Gemini needs a supported model, server-only key, and an explicitly verified no-billing setup.')
    }
  }
  if (!['true', 'false'].includes(env.NEXT_PUBLIC_ENABLE_DEMO)) {
    issues.push('NEXT_PUBLIC_ENABLE_DEMO must be true or false.')
  }
  if (env.NEXT_PUBLIC_EVALUATOR_ONLY && !['true', 'false'].includes(env.NEXT_PUBLIC_EVALUATOR_ONLY)) {
    issues.push('NEXT_PUBLIC_EVALUATOR_ONLY must be true or false when set.')
  }
  if (env.NEXT_PUBLIC_EVALUATOR_ONLY === 'true' && env.NEXT_PUBLIC_ENABLE_DEMO !== 'true') {
    issues.push('Evaluator-only mode requires NEXT_PUBLIC_ENABLE_DEMO=true.')
  }
  return issues
}

if (!process.argv.includes('--vercel-build') || process.env.VERCEL_ENV === 'production') {
  const hosted = process.argv.includes('--hosted') || process.env.VERCEL_ENV === 'production'
  const issues = deploymentIssues(process.env, hosted)
  if (issues.length) {
    for (const issue of issues) console.error(issue)
    process.exitCode = 1
  } else console.log('Deployment environment passed validation. No values were printed.')
}
