import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'

const origin='http://localhost:3000'
const directory=process.argv[2]
const backend=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
if(!directory||process.env.APP_ORIGIN!==origin||!['localhost','127.0.0.1'].includes(backend.hostname)||backend.port!=='54321'){
  throw new Error('Seed only the isolated preview stack.')
}
const draft={birth_date:'1994-05-02',adult:true,privacy:true}
const pw=()=>randomBytes(24).toString('base64url')
function client() {
  let cookie=''
  return async(operation,data)=>{
    const response=await fetch(origin+'/api/'+operation,{
      method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(data),
    })
    if(!response.ok)throw new Error(operation+' returned HTTP '+response.status)
    const cookies=response.headers.getSetCookie()
    if(cookies.length)cookie=cookies.map(value=>value.split(';')[0]).join('; ')
    return response.json()
  }
}
const admin={email:'synthetic-owner@example.com',password:pw()}
const adminAPI=client()
const invitation=(await readFile(join(directory,'synthetic-owner-invite.txt'),'utf8')).trim()
await adminAPI('register',{...admin,...draft,invitation})
const members=[
  {email:'preview-mina@example.com',name:'Mina',gender:'Woman',seeks:'Man',password:pw()},
  {email:'preview-neil@example.com',name:'Neil',gender:'Man',seeks:'Woman',password:pw()},
]
for(const {email,name,gender,seeks,password} of members){
  const {code}=await adminAPI('beta-invite-create',{email})
  const memberAPI=client()
  await memberAPI('register',{email,password,...draft,invitation:code})
  await memberAPI('save-profile',{
    name,city:'Pune',gender,pronouns:'',looking_for:[seeks],min_age:18,max_age:45,
    intention:'Long-term relationship',strict_intention:false,interests:['Coffee walks','Reading'],personal_values:['Curiosity'],
    lifestyle:2,communication:'Thoughtful messages',availability:['Saturday'],prompt_kind:'My ideal Sunday',
    prompt:'A morning reading somewhere quiet.',discovery:true,photo_enabled:true,
  })
}
await writeFile(join(directory,'synthetic-testers.json'),JSON.stringify(members.map(({email,password})=>({email,password})),null,2),{mode:0o600,flag:'wx'})
await writeFile(join(directory,'synthetic-administrator.json'),JSON.stringify(admin,null,2),{mode:0o600,flag:'wx'})
console.log('Created two independent fictional tester accounts and the isolated moderator.')
