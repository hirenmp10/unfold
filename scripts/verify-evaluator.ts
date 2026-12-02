import { readFile,readdir } from 'node:fs/promises'
import { Client } from 'pg'
import { demoAccounts } from '../src/lib/options'
import { verifyEvaluatorTarget } from './evaluator-target'

const tables=['profiles','preferences','consent_records','profile_media','daily_sets','daily_recommendations',
  'recommendation_actions','scenarios','matches','journey_participants','messages','blocked_users','reports',
  'moderation_actions','subscriptions','product_events','message_attempts','photo_upload_attempts']

function check(ok: unknown, label: string) {
  if (!ok) throw new Error(label)
  console.log(`Passed: ${label}`)
}

async function main() {
  const {NEXT_PUBLIC_SUPABASE_URL:url,SUPABASE_DB_URL:dbUrl}=process.env
  if (!url||!dbUrl) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_DB_URL.')
  verifyEvaluatorTarget(url,dbUrl)
  const database=new Client({connectionString:dbUrl})
  await database.connect()
  try {
    await database.query('begin read only')

    const tablesResult=await database.query<{secured:number}>(`select count(*)::int as secured from pg_class c
      join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relrowsecurity and c.relname=any($1::text[])`,[tables])
    check(tablesResult.rows[0].secured===tables.length,'RLS enabled on all 18 application tables')

    const access=await database.query<{safe:boolean}>(`select
      not has_table_privilege('anon','public.profiles','select')
      and not has_table_privilege('authenticated','public.preferences','select')
      and not has_table_privilege('authenticated','public.journey_participants','select')
      and not has_column_privilege('authenticated','public.messages','client_id','select')
      and has_column_privilege('authenticated','public.messages','body','select')
      and not has_function_privilege('anon','public.u_photo_key(uuid,uuid)','execute')
      and has_function_privilege('authenticated','public.u_photo_key(uuid,uuid)','execute')
      and not has_function_privilege('authenticated','public.u_prepare_delete(uuid)','execute')
      and has_function_privilege('service_role','public.u_prepare_delete(uuid)','execute')
      and not has_function_privilege('authenticated','public.u_set_media(uuid,uuid)','execute')
      and exists(select from pg_policies where schemaname='public' and tablename='messages' and policyname='chat_member_select')
      and exists(select from pg_trigger where tgrelid='auth.users'::regclass and tgname='unfold_register' and tgenabled<>'D')
      and exists(select from pg_trigger where tgrelid='auth.users'::regclass and tgname='unfold_protect_fixture_credentials' and tgenabled<>'D')
      as safe`)
    check(access.rows[0].safe,'Auth triggers, media and deletion grants, and message policy')

    const media=await database.query<{private_bucket:boolean; realtime:boolean}>(`select
      exists(select from storage.buckets where id='private-profile-media' and not public) as private_bucket,
      exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') as realtime`)
    check(media.rows[0].private_bucket,'Portrait bucket is private')
    check(media.rows[0].realtime,'Messages are included in the Realtime publication')

    const identities=await database.query<{email:string;moderator:boolean;has_media:boolean}>(`select u.email,p.moderator,
      exists(select from public.profile_media image where image.user_id=p.id) as has_media
      from auth.users u join public.profiles p on p.id=u.id
      where u.email=any($1::text[]) and u.email_confirmed_at is not null
        and u.raw_app_meta_data->>'unfold_seed'='v1' and u.raw_app_meta_data->>'unfold_public_login'='true'
        and p.is_demo and not p.deleting and not p.suspended and (p.completed or p.moderator)`,
      [demoAccounts.map(account=>account.email)])
    check(identities.rows.length===3 && demoAccounts.every((account,index)=>{
      const identity=identities.rows.find(row=>row.email===account.email)
      return identity?.moderator===(index===2) && (index===2 || identity.has_media)
    }), 'Two tagged demo members with portrait records and one tagged demo moderator')

    const counts=await database.query<{fictional:number; other_members:number}>(`select
      count(*) filter (where is_demo and completed and not moderator)::int as fictional,
      count(*) filter (where not is_demo)::int as other_members from public.profiles`)
    check(counts.rows[0].fictional===22 && counts.rows[0].other_members===0,'Dedicated database has 22 fictional profiles and no non-demo profiles')

    const ledger=await database.query<{exists:boolean}>("select to_regclass('supabase_migrations.schema_migrations') is not null as exists")
    if (ledger.rows[0].exists) {
      const directory=new URL('../supabase/migrations/',import.meta.url)
      const files=(await readdir(directory)).filter(file=>file.endsWith('.sql'))
      const applied=await database.query<{version:string;name:string;statements:string[]}>(
        'select version,name,statements from supabase_migrations.schema_migrations')
      const verified=await Promise.all(files.map(async file=>{
        const [version,...nameParts]=file.slice(0,-4).split('_')
        if (applied.rows.some(row=>row.version===version)) return true
        // The hosted connector records the application timestamp and stores the full SQL.
        const source=(await readFile(new URL(file,directory),'utf8')).trimEnd()
        return applied.rows.some(row=>row.name===nameParts.join('_') &&
          row.statements?.length===1 && row.statements[0].trimEnd()===source)
      }))
      check(verified.every(Boolean),'Supabase migration ledger includes every repository migration')
    } else {
      const hostname=new URL(url).hostname
      if (!['localhost','127.0.0.1','[::1]'].includes(hostname)) throw new Error('The linked cloud migration ledger is missing.')
      console.log('Local database has no CLI migration ledger. Checks above used the installed schema.')
    }
  } finally {
    await database.end()
  }
}

main().catch(error=>{console.error(error instanceof Error?error.message:'Evaluator database check failed.');process.exitCode=1})
