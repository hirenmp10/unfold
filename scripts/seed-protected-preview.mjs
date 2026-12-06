import {chmod,lstat,mkdtemp,readFile,writeFile,rename,rmdir,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import pg from 'pg'
import {createClient} from '@supabase/supabase-js'

const origin='http://localhost:3000'
const directory=process.argv[2]
const backend=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const database=new URL(process.env.SUPABASE_DB_URL)
const loopback=url=>['localhost','127.0.0.1'].includes(url.hostname)
if(!directory||process.env.APP_ORIGIN!==origin||backend.protocol!=='http:'||!loopback(backend)||
   database.protocol!=='postgresql:'||!loopback(database)||database.pathname!=='/postgres'||
   !['54321:54322','55471:55472'].includes(backend.port+':'+database.port)){
  throw new Error('Seed only the isolated preview stack.')
}

const fixtures=[
  {email:'synthetic-owner@example.com',administrator:true},
  {email:'preview-mina@example.com',name:'Mina',gender:'Woman',seeks:'Man'},
  {email:'preview-neil@example.com',name:'Neil',gender:'Man',seeks:'Woman'},
]
const random=()=>randomBytes(32).toString('base64url')
const draft={birth_date:'1994-05-02',adult:true,privacy:true}
const service=createClient(backend.origin,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const db=new pg.Client({connectionString:database.href})

async function credentials(file,fallback){
  const path=join(directory,file)
  async function protect(target) {
    const info=await lstat(target)
    if(!info.isFile()||info.uid!==process.getuid()||info.nlink!==1)throw new Error('Unsafe preview credential file.')
    await chmod(target,0o600)
    if(((await lstat(target)).mode&0o777)!==0o600)throw new Error('Preview credential file is not owner-only.')
  }
  try {
    await protect(path)
    return JSON.parse(await readFile(path,'utf8'))
  }
  catch(error){if(error.code!=='ENOENT')throw error}
  const temporary=await mkdtemp(join(directory,'.credentials-'))
  const candidate=join(temporary,file)
  try {
    await writeFile(candidate,JSON.stringify(fallback,null,2),{mode:0o600,flag:'wx'})
    await protect(candidate)
    await rename(candidate,path)
    await protect(path)
  } finally {
    await unlink(candidate).catch(error=>{if(error.code!=='ENOENT')throw error})
    await rmdir(temporary)
  }
  return fallback
}
function client() {
  let cookie=''
  return async(operation,data)=>{
    const response=await fetch(origin+'/api/'+operation,{
      method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(data),
      signal:AbortSignal.timeout(10000),
    })
    const next=response.headers.getSetCookie()
    if(next.length)cookie=next.map(value=>value.split(';')[0]).join('; ')
    return response
  }
}

async function ensureAccount(fixture,account){
  if(account.email!==fixture.email||typeof account.password!=='string'||account.password.length<10){
    throw new Error('The stored preview credentials do not match the expected fictional identities.')
  }
  const api=client()
  const login=await api('login',account)
  if(login.ok)return completeProfile(api,fixture)
  if(login.status!==401)throw new Error('Fictional sign-in returned HTTP '+login.status)
  const {rows:[existing]}=await db.query(`select u.id,p.moderator,u.raw_app_meta_data->>'unfold_beta' as admitted
    from auth.users u left join public.profiles p on p.id=u.id where lower(u.email)=$1`,[account.email])
  if(existing){
    if(existing.admitted!=='true'||existing.moderator!==Boolean(fixture.administrator)){
      throw new Error('An existing identity does not match the isolated preview fixture.')
    }
    const changed=await service.auth.admin.updateUserById(existing.id,{password:account.password})
    if(changed.error||!(await api('login',account)).ok)throw new Error('Could not restore the fictional fixture sign-in.')
    return completeProfile(api,fixture)
  }
  const invitation=random()
  await db.query('begin')
  try {
    await db.query('update unfold_private.beta_state set active=true where not active')
    await db.query(`insert into unfold_private.beta_invites(email,digest,expires_at,administrator)
      values($1,$2,now()+interval '15 minutes',$3)`,[
      account.email,createHash('sha256').update(invitation).digest('hex'),Boolean(fixture.administrator),
    ])
    await db.query('commit')
  } catch (error) {
    await db.query('rollback')
    throw error
  }
  const joined=await api('register',{...account,...draft,invitation})
  if(!joined.ok)throw new Error('Fictional registration returned HTTP '+joined.status)
  await completeProfile(api,fixture)
}

async function completeProfile(api,fixture) {
  if(fixture.administrator)return
  const profile=await api('me',{})
  if(!profile.ok)throw new Error('Fictional profile lookup returned HTTP '+profile.status)
  if((await profile.json()).completed)return
  const saved=await api('save-profile',{
    name:fixture.name,city:'Pune',gender:fixture.gender,pronouns:'',looking_for:[fixture.seeks],min_age:18,max_age:45,
    intention:'Long-term relationship',strict_intention:false,interests:['Coffee walks','Reading'],personal_values:['Curiosity'],
    lifestyle:2,communication:'Thoughtful messages',availability:['Saturday'],prompt_kind:'My ideal Sunday',
    prompt:'A morning reading somewhere quiet.',discovery:true,photo_enabled:true,
  })
  if(!saved.ok)throw new Error('Fictional profile setup returned HTTP '+saved.status)
}

await db.connect()
try {
  const {rows:[scope]}=await db.query("select count(*)::int as outsiders from auth.users where email is null or email not like '%@example.com'")
  if(scope.outsiders)throw new Error('A non-fictional identity exists in this backend.')
  const fixtureAccount=fixture=>({email:fixture.email,password:random()})
  const admin=await credentials('synthetic-administrator.json',fixtureAccount(fixtures[0]))
  const testers=await credentials('synthetic-testers.json',fixtures.slice(1).map(fixtureAccount))
  if(!Array.isArray(testers)||testers.length!==2)throw new Error('Expected two fictional tester records.')
  for(const [index,account] of [admin,...testers].entries())await ensureAccount(fixtures[index],account)
  console.log('Fictional preview fixtures are ready.')
} finally {await db.end()}
