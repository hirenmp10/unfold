const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])

export function verifyEvaluatorTarget(apiUrl: string, databaseUrl: string, env = process.env) {
  const api = new URL(apiUrl)
  const database = new URL(databaseUrl)
  if (!['postgresql:', 'postgres:'].includes(database.protocol)) throw new Error('Use a PostgreSQL connection string for SUPABASE_DB_URL.')
  if (loopback.has(api.hostname) && loopback.has(database.hostname)) return

  const ref = env.SUPABASE_EVALUATION_PROJECT_REF
  if (env.ALLOW_DEMO_SEED !== 'true' || !ref || !/^[a-z0-9]{20}$/.test(ref)) {
    throw new Error('Hosted fixtures require ALLOW_DEMO_SEED=true and the dedicated SUPABASE_EVALUATION_PROJECT_REF.')
  }
  if (api.origin !== `https://${ref}.supabase.co` || api.pathname !== '/' || api.search || api.hash || api.username || api.password) {
    throw new Error('The hosted Supabase API URL must match the dedicated evaluator project reference.')
  }
  const direct = database.hostname === `db.${ref}.supabase.co` && database.username === 'postgres'
  const sessionPooler = database.hostname.endsWith('.pooler.supabase.com') && database.username === `postgres.${ref}`
  if ((!direct && !sessionPooler) || (database.port && database.port !== '5432')) {
    throw new Error('Use this project’s direct connection or session pooler on port 5432.')
  }
  if (!['require','verify-ca','verify-full'].includes(database.searchParams.get('sslmode') ?? '')) {
    throw new Error('Add sslmode=require or stronger to the hosted evaluator database URL.')
  }
}
