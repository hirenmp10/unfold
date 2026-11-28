import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Client } from 'pg'

const url=process.env.SUPABASE_DB_URL??'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const members=[randomUUID(),randomUUID()]
const [a,b]=members
const connect=async()=>{
  const client=new Client({connectionString:url,statement_timeout:8_000})
  await client.connect()
  return client
}
const [setup,first,second]=await Promise.all([connect(),connect(),connect()])

async function actor(client,id) {
  await client.query('set role authenticated')
  await client.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
}

try {
  await setup.query(`insert into auth.users(id,email,raw_user_meta_data)
    select id,id::text||'@example.com','{"birth_date":"1996-02-12","adult":true,"privacy":true}'::jsonb
    from unnest($1::uuid[]) id`,[members])
  await setup.query(`update profiles set name='Concurrency fixture',gender='Woman',city='Chennai',completed=true
    where id=any($1::uuid[])`,[members])
  await setup.query(`insert into preferences(user_id,looking_for,min_age,max_age,intention,interests,personal_values,lifestyle,communication,availability)
    select id,array['Woman'],18,65,'Open to exploring',array['Films'],array['Kindness'],2,'Prefer a call',array['Sunday']
    from unnest($1::uuid[]) id`,[members])
  const day="timezone('Asia/Kolkata',now())::date"
  await setup.query(`insert into daily_sets(viewer,day) select id,${day} from unnest($1::uuid[]) id`,[members])
  await setup.query(`insert into daily_recommendations(viewer,day,slot,candidate,compatibility)
    values ($1,${day},1,$2,'{}'),($2,${day},1,$1,'{}')`,members)
  await Promise.all([actor(first,a),actor(second,b)])

  const results=await Promise.all([
    first.query("select u_decide($1,'interest')->>'match_id' as match",[b]),
    second.query("select u_decide($1,'interest')->>'match_id' as match",[a]),
  ])
  const stored=await setup.query('select id from matches where (low_id,high_id)=(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid))',members)
  assert.equal(stored.rowCount,1)
  const match=stored.rows[0].id
  assert.ok(results.some(result=>result.rows[0].match===match))
  console.log('Reciprocal interest committed one match.')

  await Promise.all([
    first.query("select u_progress($1,'skip','')",[match]),
    second.query("select u_progress($1,'skip','')",[match]),
  ])
  await actor(second,a)
  const input=[match,'One message, two concurrent deliveries.',randomUUID()]
  const sends=await Promise.all([first,second].map(client=>client.query("select u_send($1,$2,$3)->>'id' as id",input)))
  assert.equal(sends[0].rows[0].id,sends[1].rows[0].id)
  assert.equal((await setup.query('select id from messages where match_id=$1',[match])).rowCount,1)
  console.log('Concurrent send retries returned one persisted message.')

  await actor(second,b)
  await first.query('begin')
  await first.query('select u_block($1,true)',[b])
  const blocked=second.query("select u_send($1,'After block')",[match]).then(()=>null,error=>error.code)
  await first.query('commit')
  assert.equal(await blocked,'42501')
  console.log('A send ordered after a block was denied.')

  await setup.query('begin')
  await setup.query('set local role service_role')
  await setup.query('select u_prepare_delete($1)',[a])
  const late=second.query("select u_report($1,'Spam','Late report')",[a]).then(()=>null,error=>error.code)
  await setup.query('commit')
  assert.equal(await late,'42501')
  console.log('A report ordered after deletion preparation was denied.')
} finally {
  await Promise.all([setup,first,second].map(client=>client.query('rollback')))
  await setup.query('delete from auth.users where id=any($1::uuid[])',[members])
  await Promise.all([setup.end(),first.end(),second.end()])
}
