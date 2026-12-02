import 'server-only'
import {createHash,randomBytes} from 'node:crypto'
import type {NextRequest} from 'next/server'
import {z} from 'zod'
import {registration} from '@/lib/schema'
import {session,storageService} from '@/lib/supabase-server'
import {betaRecovery} from './beta-config'
import {redeemBetaInvitation} from './beta-registration'
import {RequestError,rpcError} from './http'

const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
const captcha=z.string().min(1).max(2048)
const admission=registration.extend({invitation:z.string().max(43).optional(),captcha:captcha.optional(),community:z.boolean().optional()})
const waitlist=z.object({email:z.email().max(254),captcha})
type Limit='login'|'login-network'|'recover'|'signup'|'waitlist'|'oauth'

export function accessConfiguration() {
  const env=process.env
  const siteKey=env.BETA_TURNSTILE_SITE_KEY
  const captchaReady=Boolean(siteKey?.match(/^[A-Za-z0-9_-]{1,100}$/)&&env.BETA_TURNSTILE_SECRET_KEY)
  const requested=env.BETA_REGISTRATION_MODE
  const mode=requested==='public'&&captchaReady&&betaRecovery()&&env.BETA_PUBLIC_REGISTRATION_APPROVED==='true'?'public':
    requested==='waitlist'&&captchaReady?'waitlist':'invite_only'
  return {mode,siteKey:mode==='invite_only'?null:siteKey!,google:env.BETA_GOOGLE_ENABLED==='true'} as const
}

function network(request:NextRequest) {
  const claimed=process.env.VERCEL==='1'?request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim():null
  return claimed?.match(/^[0-9a-f:.]{3,45}$/i)?claimed:'application'
}

export async function limitBetaAuth(request:NextRequest,action:Limit,identity?:string) {
  const address=network(request)
  const key=identity?.toLowerCase().trim()
  const service=storageService()
  const allowed=await service.rpc('u_beta_auth_limit',{p_action:action,p_hash:digest(
    key?(action==='recover'?key:address+'|'+key):address
  )})
  if(allowed.error)rpcError(allowed.error)
  if(allowed.data!==true)throw new RequestError(429,'Too many attempts. Try again in a few minutes.')
}

async function verifyCaptcha(token:string,action:'signup'|'waitlist',request:NextRequest) {
  const secret=process.env.BETA_TURNSTILE_SECRET_KEY
  if(!secret)throw new RequestError(503,'Registration verification is unavailable.')
  const body=new URLSearchParams({secret,response:token})
  const ip=network(request)
  if(ip!=='application')body.set('remoteip',ip)
  try {
    const check=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
      method:'POST',body,cache:'no-store',signal:AbortSignal.timeout(5000),
    })
    if(!check.ok)throw new Error('Verification service unavailable')
    const result=z.object({success:z.boolean(),hostname:z.string().optional(),action:z.string().optional()}).parse(await check.json())
    if(result.success&&result.action===action&&result.hostname===new URL(process.env.APP_ORIGIN!).hostname)return
  } catch {
    throw new RequestError(503,'Could not verify the challenge. Try again.')
  }
  throw new RequestError(400,'Complete the verification challenge again.')
}

export async function betaRegister(db:Awaited<ReturnType<typeof session>>,request:NextRequest,callback:URL,input:unknown) {
  const data=admission.parse(input)
  await limitBetaAuth(request,'signup',data.email)
  if(data.invitation)return redeemBetaInvitation(data)
  if(accessConfiguration().mode!=='public')throw new RequestError(400,'UNFOLD currently requires an invitation.')
  if(!data.community)throw new RequestError(400,'Accept the community guidelines to continue.')
  await verifyCaptcha(captcha.parse(data.captcha),'signup',request)
  const code=randomBytes(32).toString('base64url')
  const reserved=await storageService().rpc('u_beta_signup_ticket',{p_email:data.email,p_digest:digest(code)})
  if(reserved.error)rpcError(reserved.error)
  const result=await db.auth.signUp({email:data.email,password:data.password,options:{
    emailRedirectTo:callback.href,
    data:{birth_date:data.birth_date,adult:data.adult,privacy:data.privacy,community:true,unfold_registration_ticket:code},
  }})
  if(result.error?.status===429)throw new RequestError(429,'Wait before requesting another verification email.')
  if(result.error?.status&&result.error.status>=500)throw new RequestError(503,'Email registration is temporarily unavailable.')
  // Email enumeration protections are provided by the Auth provider too.
  if(result.data.session) {
    await db.auth.signOut({scope:'local'})
    throw new RequestError(503,'Email verification is unavailable.')
  }
  return {signedIn:false,verificationRequired:true}
}

export async function joinBetaWaitlist(request:NextRequest,input:unknown) {
  if(accessConfiguration().mode!=='waitlist')throw new RequestError(404,'The waitlist is unavailable.')
  const data=waitlist.parse(input)
  await limitBetaAuth(request,'waitlist')
  await verifyCaptcha(data.captcha,'waitlist',request)
  const result=await storageService().rpc('u_beta_waitlist_add',{p_email:data.email})
  if(result.error)rpcError(result.error)
  return {}
}

export async function betaGoogle(db:Awaited<ReturnType<typeof session>>,request:NextRequest,callback:URL) {
  if(!accessConfiguration().google)throw new RequestError(404,'Google sign-in is unavailable.')
  await limitBetaAuth(request,'oauth')
  const result=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback.href,skipBrowserRedirect:true}})
  if(result.error||!result.data.url||new URL(result.data.url).origin!==new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin)
    throw new RequestError(503,'Google sign-in is temporarily unavailable.')
  return {url:result.data.url}
}
