import assert from 'node:assert/strict'
import {createECDH,randomBytes,randomUUID} from 'node:crypto'
import {readFile,stat} from 'node:fs/promises'
import {join} from 'node:path'
import WebSocket from 'next/dist/compiled/ws/index.js'
import {isRelaySignIn,previewRequestHeaders,previewResponseDiagnostic} from './preview-forwarding.mjs'

const state=process.argv[2]
const local=process.env.UNFOLD_PREVIEW_CHECK_LOCAL==='true'
const host=local?'localhost:3400':process.env.CODESPACE_NAME+'-3400.'+process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
if(!state||(!local&&(process.env.CODESPACES!=='true'||!/^[a-z0-9-]+-3400\.app\.github\.dev$/.test(host)))){
  throw new Error('Run this check in the existing Codespace with its original private preview directory.')
}
const origin=(local?'http://':'https://')+host
const directory=await stat(state)
assert(directory.isDirectory()&&(directory.mode&0o077)===0,'Preview fixture directory must be private.')
const access=(await readFile(join(state,'preview-access.txt'),'utf8')).trim()
assert(/^[a-zA-Z0-9_-]{32,128}$/.test(access),'The preview access file does not contain a valid fixture.')
const adminAccount=JSON.parse(await readFile(join(state,'synthetic-administrator.json'),'utf8'))
assert(['synthetic-owner@example.com','beta-admin@example.com'].includes(adminAccount.email),'Only known synthetic administrators are allowed.')
const stack=await readFile(join(state,'supabase.env'),'utf8')
function stackSetting(name){
  const value=stack.match(new RegExp('^'+name+'=(.+)$','m'))?.[1]
  return value?.replace(/^"|"$/g,'')
}
const backend=new URL(stackSetting('API_URL'))
assert(backend.protocol==='http:'&&['localhost','127.0.0.1'].includes(backend.hostname)&&
  ['54321','55471'].includes(backend.port),'Preview verification requires the disposable loopback backend.')
const publishable=stackSetting('PUBLISHABLE_KEY')??stackSetting('ANON_KEY')
assert(publishable,'Missing preview Realtime public key.')

let relayToken
function client(){
  const cookies=new Map()
  return {
    cookies,
    async call(path,{method='GET',data,body,type,requestOrigin=origin}={}){
      const headers={Accept:'application/json'}
      if(relayToken)headers['X-Github-Token']=relayToken
      if(cookies.size)headers.Cookie=Array.from(cookies,([k,v])=>k+'='+v).join('; ')
      if(method!=='GET')Object.assign(headers,previewRequestHeaders(origin,requestOrigin))
      if(type||data!==undefined)headers['Content-Type']=type??'application/json'
      const reply=await fetch(origin+path,{
        method,headers,body:data===undefined?body:JSON.stringify(data),redirect:'manual',signal:AbortSignal.timeout(15000),
      })
      for(const header of reply.headers.getSetCookie()){
        const [pair]=header.split(';')
        const idx=pair.indexOf('=')
        const key=pair.slice(0,idx),value=pair.slice(idx+1)
        if(value)cookies.set(key,value)
        else cookies.delete(key)
      }
      return reply
    },
  }
}
const post=(session,operation,data={})=>session.call('/api/'+operation,{method:'POST',data})
function status(reply,expected,label){
  const diagnostic=previewResponseDiagnostic(reply.status,name=>reply.headers.get(name),origin)
  assert.equal(reply.status,expected,`${label} (${diagnostic})`)
  assert.equal(reply.headers.get('x-unfold-preview')==='gateway',true,`${label} (${diagnostic})`)
  return reply
}
async function result(session,operation,data={}){
  return status(await post(session,operation,data),200,operation).json()
}
async function admit(session){
  const reply=status(await session.call('/__preview-access',{
    method:'POST',body:new URLSearchParams({code:access}),type:'application/x-www-form-urlencoded',
  }),303,'Preview gate accepts the existing access code')
  assert(reply.headers.get('location')==='/login','The gateway redirected to the local login page.')
  assert(reply.headers.getSetCookie().some(c=>/HttpOnly/i.test(c)&&
    (local||(/^__Host-unfold-preview=/.test(c)&&/; Secure/i.test(c)))),'Gate cookie security')
}
function realtime(channel,session,accessToken,changes){
  const url=new URL('/realtime/v1/websocket',origin.replace(/^http/,'ws'))
  url.searchParams.set('apikey',publishable)
  url.searchParams.set('vsn','1.0.0')
  const headers={...previewRequestHeaders(origin,origin),
    'Sec-Fetch-Mode':'websocket',Cookie:Array.from(session.cookies,([k,v])=>k+'='+v).join('; ')}
  if(relayToken)headers['X-Github-Token']=relayToken
  const socket=new WebSocket(url,{headers,handshakeTimeout:12000})
  const events=[]
  const topic='realtime:'+channel
  const ready=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('No scoped Realtime subscription acknowledgement.')),15000)
    socket.once('open',()=>socket.send(JSON.stringify({topic,event:'phx_join',ref:'1',payload:{
      access_token:accessToken,config:{postgres_changes:changes,private:false},
    }})))
    socket.on('error',()=>{clearTimeout(timer);reject(new RealtimeHandshakeError('No HTTP response from Realtime transport.'))})
    socket.once('unexpected-response',(_request,response)=>{
      clearTimeout(timer)
      const diagnostic=previewResponseDiagnostic(response.statusCode,name=>response.headers[name],origin)
      reject(new RealtimeHandshakeError(diagnostic))
      response.resume()
      socket.terminate()
    })
    socket.on('message',raw=>{
      const event=JSON.parse(String(raw))
      if(event.topic!==topic)return
      if(event.event==='postgres_changes')events.push(event.payload.data)
      if(event.event!=='phx_reply')return
      clearTimeout(timer)
      if(event.payload.status==='ok'&&event.payload.response?.postgres_changes?.length===changes.length)resolve()
      else reject(new Error('Scoped Realtime subscription was rejected.'))
    })
  })
  return {
    ready,
    stop:()=>socket.terminate(),
    async event(test,label){
      for(let attempt=0;attempt<50;attempt++){
        if(events.some(test))return
        await new Promise(resolve=>setTimeout(resolve,200))
      }
      throw new Error(label+' event did not arrive.')
    },
  }
}
class RealtimeHandshakeError extends Error {}

const profile={city:'Chennai',pronouns:'',min_age:18,max_age:50,strict_intention:false,
  intention:'Long-term relationship',interests:['Reading','Coffee walks'],personal_values:['Curiosity'],lifestyle:2,
  communication:'Thoughtful messages',availability:['Saturday'],prompt_kind:'My ideal Sunday',
  prompt:'A synthetic profile that enjoys reading quietly.',discovery:true,photo_enabled:true}
const run=randomBytes(5).toString('hex')
const created=[]
const subscriptions=[]
let stage='HTTPS and gate'

try {
  const guest=client()
  let gate=await guest.call('/__preview-access')
  if(!local&&gate.status===302&&isRelaySignIn(gate.headers.get('location'),origin)&&process.env.GITHUB_TOKEN){
    relayToken=process.env.GITHUB_TOKEN
    gate=await guest.call('/__preview-access')
  }
  status(gate,200,'Protected HTTPS gateway')
  assert(/UNFOLD protected preview/.test(await gate.text()),'The gateway served the protected access page.')
  status(await post(guest,'me'),401,'Signed-out caller blocked at the gateway')
  await admit(guest)
  status(await post(guest,'me'),401,'Gateway-only caller blocked by application authentication')
  status(await guest.call('/rest/v1/profiles'),404,'No direct database REST access')
  const crossOrigin=status(await guest.call('/api/me',{method:'POST',data:{},requestOrigin:'https://outside.example.com'}),403,'Cross-origin write')
  assert.equal(crossOrigin.headers.get('x-unfold-preview-rejection'),'origin','Gateway blocked the cross-origin write')
  status(await post(guest,'register',{email:'uninvited-'+run+'@example.com',password:randomUUID(),adult:true,privacy:true,birth_date:'1994-05-02'}),400,'Public registration closed')
  console.log('PASS protected gateway, anonymous and cross-origin denial, invite-only admission')

  stage='synthetic member setup'
  const moderator=client()
  await admit(moderator)
  await result(moderator,'login',adminAccount)
  const adminSecurity=await result(moderator,'beta-admin-mfa',{action:'status'})
  assert.equal(adminSecurity.verified,false)
  status(await post(moderator,'beta-trust-queue'),403,'Administrator requires MFA to open the Trust Centre')
  for(const [name,gender,seeks,city] of [
    ['Asha','Woman','Man','Chennai'],['Ishan','Man','Woman','Chennai'],['Meera','Woman','Woman','Delhi NCR'],
  ]){
    const session=client()
    await admit(session)
    const account={email:'preview-check-'+name.toLowerCase()+'-'+run+'@example.com',password:randomBytes(24).toString('base64url')}
    const {code}=await result(moderator,'beta-invite-create',{email:account.email})
    await result(session,'register',{...account,invitation:code,birth_date:'1994-05-02',adult:true,privacy:true})
    created.push(session)
    await result(session,'save-profile',{...profile,city,name:name+' '+run,gender,looking_for:[seeks]})
  }
  const [first,second,outsider]=created
  const a=await result(first,'me'),b=await result(second,'me')
  assert(a.id&&b.id&&a.id!==b.id)
  for(const session of [first,second])await result(session,'settings',{p_notifications:true})
  status(await post(first,'beta-trust-queue'),403,'Member cannot open the Trust Centre')
  status(await post(first,'beta-admin-mfa',{action:'status'}),403,'Member cannot query administrator factors')
  assert((await (await first.call('/home')).text()).includes(a.name),'Authenticated Home shows fictional member')
  console.log('PASS isolated member authentication, Home, member/admin role denials and MFA requirement')

  stage='Discover views and profile editing'
  const browse=(session,mode,extra={})=>result(session,'beta-discovery',{p_mode:mode,...extra})
  for(const mode of ['for-you','explore','new']){
    const found=(await browse(first,mode)).cards.find(card=>card.id===b.id)
    assert(found,'Peer is eligible in '+mode)
    assert(found.compatibility?.factors,'Compatibility explanation is available')
    for(const key of ['email','birth_date','private_bio','storage_key'])assert(!(key in found),'Discover response includes a private field')
  }
  assert((await browse(first,'search',{p_search:b.name})).cards.some(card=>card.id===b.id),'Scoped name search')
  assert(!(await browse(first,'explore',{p_intention:'Casual dating'})).cards.some(card=>card.id===b.id),'Intention filter')
  status(await post(first,'beta-rank'),400,'Gemini requires explicit consent')
  await result(first,'decide',{p_target:b.id,p_decision:'pass'})
  assert((await browse(first,'reconsider')).cards.some(card=>card.id===b.id),'Reconsider after a pass')
  await result(first,'beta-undo-pass',{p_target:b.id})
  assert((await browse(first,'for-you')).cards.some(card=>card.id===b.id),'Refresh reflects Undo Pass')
  await result(first,'save-profile',{...profile,name:a.name,gender:'Woman',looking_for:['Man'],prompt:'A saved fictional profile edit for verification.'})
  assert.equal((await result(first,'me')).name,a.name)
  const bio='Private fictional bio verification '+run
  await result(first,'beta-bio',{p_body:bio})
  assert.equal(await result(first,'beta-bio'),bio)
  assert(!(await browse(second,'explore')).cards.some(card=>JSON.stringify(card).includes(bio)),'Private bio leaked in Discover')
  console.log('PASS For You, Explore, Search, New, filters, pass, Reconsider, Undo, refresh and private bio')

  stage='Realtime matching and photo consent'
  const rt=await result(second,'beta-realtime')
  const accountChannel=realtime('account-'+b.id,second,rt.accessToken,
    [{event:'*',schema:'public',table:'beta_refresh',filter:'member=eq.'+b.id}])
  subscriptions.push(accountChannel)
  await accountChannel.ready
  assert.equal((await result(first,'decide',{p_target:b.id,p_decision:'interest'})).match_id,null)
  await accountChannel.event(event=>event.table==='beta_refresh'&&event.record?.member===b.id,'Incoming-interest')
  const {match_id:match}=await result(second,'decide',{p_target:a.id,p_decision:'interest'})
  assert(match,'Mutual interest must create a match')
  const portrait=await readFile('public/cafe.webp')
  for(const session of [first,second]){
    status(await session.call('/api/photo',{method:'POST',body:portrait,type:'image/webp'}),200,'Synthetic portrait upload')
    await result(session,'progress',{p_match:match,p_step:'icebreaker',p_value:'A fictional reading checkpoint.'})
  }
  const initial=await result(first,'journey',{p_match:match})
  await result(first,'progress',{p_match:match,p_step:'scenario',p_value:initial.options[0]})
  const partner=await result(second,'journey',{p_match:match})
  assert.equal(partner.their_answer,null)
  await result(second,'progress',{p_match:match,p_step:'scenario',p_value:initial.options[1]})
  const media='/api/photo/'+b.id+'?match='+match
  status(await first.call(media),404,'Hidden before consent')
  await result(first,'progress',{p_match:match,p_step:'photo',p_value:'yes',p_photo_version:initial.own_photo_version})
  status(await first.call(media),404,'One member cannot reveal a portrait')
  await result(second,'progress',{p_match:match,p_step:'photo',p_value:'yes',p_photo_version:partner.own_photo_version})
  status(await first.call(media),200,'Mutually consented portrait')
  status(await outsider.call(media),404,'Outsider cannot read a consented portrait')
  await result(second,'progress',{p_match:match,p_step:'photo',p_value:'no'})
  status(await first.call(media),404,'Revoked portrait')
  status(await post(outsider,'beta-chat-snapshot',{p_match:match}),403,'Outsider cannot read chat')
  console.log('PASS scoped Realtime interest, matching, private choices, photo version consent and withdrawal')

  stage='Realtime messaging and notifications'
  const conversation=realtime('connection-'+match,second,rt.accessToken,[
    {event:'INSERT',schema:'public',table:'messages',filter:'match_id=eq.'+match},
    {event:'*',schema:'public',table:'beta_typing',filter:'match_id=eq.'+match},
  ])
  subscriptions.push(conversation)
  await conversation.ready
  await result(first,'beta-typing',{p_match:match})
  await conversation.event(event=>event.table==='beta_typing'&&event.record?.user_id===a.id,'Recipient typing')
  const message='Synthetic release message '+run
  const sent=await result(first,'send',{p_match:match,p_body:message,p_client_id:randomUUID()})
  await conversation.event(event=>event.table==='messages'&&event.record?.body===message,'Recipient message')
  assert((await result(second,'beta-chat-snapshot',{p_match:match})).messages.some(item=>item.body===message))
  assert((await result(second,'beta-unread')).unread>=1)
  await result(second,'read',{p_match:match,p_through:sent.id})
  assert.equal((await result(second,'beta-unread')).unread,0)
  await result(second,'beta-push-preferences',{p_kinds:['message'],p_start:1320,p_end:480,p_zone:'Asia/Kolkata'})
  const hours=await result(second,'beta-push-preferences')
  assert.equal(hours.start,1320)
  assert.equal(hours.end,480)
  const push=await result(second,'beta-push-key')
  if(push.publicKey){
    const point=Buffer.from(push.publicKey,'base64url')
    assert.equal(point.length,65)
    const curve=createECDH('prime256v1')
    curve.generateKeys()
    assert.equal(curve.computeSecret(point).length,32)
    console.log('PASS preview publishes a VAPID public key')
  } else console.log('OPEN preview VAPID public key is unavailable')
  console.log('PASS authorized Realtime typing and delivery, persisted chat, unread count and quiet hours')

  stage='moderation boundaries'
  await result(first,'report',{p_target:b.id,p_reason:'Harassment',p_notes:'Synthetic release check '+run})
  const change={p_member:b.id,p_suspended:true}
  status(await post(first,'beta-suspend',change),403,'A member cannot suspend another member')
  const suspension=await post(moderator,'beta-suspend',change)
  if(adminSecurity.required){
    status(suspension,403,'Legacy moderation requires MFA when configured')
  } else {
    status(suspension,200,'Synthetic moderator can suspend a temporary fixture')
    try {status(await post(second,'beta-chat-snapshot',{p_match:match}),403,'Suspended member cannot access chat')}
    finally {await result(moderator,'beta-suspend',{...change,p_suspended:false})}
  }
  console.log('PASS fictional reporting, moderator enforcement and restoration policy')
} catch(error){
  const detail=error instanceof RealtimeHandshakeError?'Realtime handshake: '+error.message:
    error instanceof assert.AssertionError?error.message:'Transport or setup error. Check the Codespace app and gateway logs.'
  console.error('FAIL '+stage+': '+detail)
  process.exitCode=1
} finally {
  for(const subscription of subscriptions)subscription.stop()
  let removed=0
  for(const session of created){
    try {if((await post(session,'delete',{confirm:'DELETE'})).ok)removed++} catch {}
  }
  if(removed!==created.length){
    console.error('Cleanup failed for '+(created.length-removed)+' temporary preview-check accounts.')
    process.exitCode=1
  } else if(created.length)console.log('Removed '+removed+' temporary preview-check accounts.')
}
