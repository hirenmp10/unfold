import {createHash,randomBytes} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
import {isAbsolute} from 'node:path'
import {Client} from 'pg'
import {z} from 'zod'

async function main() {
  const [address,output]=process.argv.slice(2)
  const email=z.email().parse(address).toLowerCase()
  if (!output || !isAbsolute(output)) throw new Error('Provide an absolute path for a new private invite file.')
  const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL??'')
  const dbUrl=new URL(process.env.SUPABASE_DB_URL??'')
  const local=(host:string)=>['localhost','127.0.0.1','[::1]'].includes(host)
  const ref=process.env.SUPABASE_BETA_PROJECT_REF
  const hosted=Boolean(ref && /^[a-z0-9]{20}$/.test(ref) && ref!=='psjxbupmotlqzqqqysso'
    && api.origin===`https://${ref}.supabase.co`
    && (dbUrl.hostname===`db.${ref}.supabase.co` || (dbUrl.hostname.endsWith('.pooler.supabase.com')&&dbUrl.username===`postgres.${ref}`))
    && dbUrl.searchParams.get('sslmode')==='verify-full')
  if (process.env.NEXT_PUBLIC_UNFOLD_BETA!=='true' || !((local(api.hostname)&&local(dbUrl.hostname))||hosted)) {
    throw new Error('Configure the dedicated beta project and verify-full TLS, or use a disposable local project.')
  }
  const connection=new Client({connectionString:dbUrl.href})
  await connection.connect()
  try {
    await connection.query('begin')
    // Auth inserts and a second setup attempt must wait for this check.
    await connection.query('lock table auth.users in share row exclusive mode')
    const {rows:[state]}=await connection.query(`select active,
      (select count(*) from auth.users)::int as identities,
      (select count(*) from unfold_private.beta_invites)::int as invitations
      from unfold_private.beta_state`)
    if (!state||state.active||state.identities||state.invitations) throw new Error('The database must be fresh and empty.')
    const code=randomBytes(32).toString('base64url')
    await connection.query('update unfold_private.beta_state set active=true')
    await connection.query(`insert into unfold_private.beta_invites(email,digest,expires_at,administrator)
      values($1,$2,now()+interval '48 hours',true)`,[email,createHash('sha256').update(code).digest('hex')])
    await writeFile(output,`${code}\n`,{mode:0o600,flag:'wx'})
    await connection.query('commit')
    console.log('The beta is active. The first administrator invitation was written to the private file.')
  } catch (error) {
    await connection.query('rollback')
    throw error
  } finally {
    await connection.end()
  }
}

main().catch(()=>{console.error('Beta setup failed. Check the target, schema, empty auth store, and private output path.');process.exitCode=1})
