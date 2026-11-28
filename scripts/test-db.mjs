import { spawnSync } from 'node:child_process'

const database = new URL(process.env.SUPABASE_DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres')
const result = spawnSync('psql', ['-X','-v','ON_ERROR_STOP=1','-f','tests/integration/database.sql'], {
  stdio:'inherit',
  env:{...process.env,PGHOST:database.hostname,PGPORT:database.port||'5432',PGDATABASE:decodeURIComponent(database.pathname.slice(1)),
    PGUSER:decodeURIComponent(database.username),PGPASSWORD:decodeURIComponent(database.password),PGSSLMODE:database.searchParams.get('sslmode')||'prefer'},
})
if (result.error) console.error(result.error.code==='ENOENT'?'Install the PostgreSQL client (psql) to run SQL assertions.':'The PostgreSQL client could not start.')
process.exitCode=result.status??1
