import 'server-only'
import type {session} from '@/lib/supabase-server'
import {operations} from '@/lib/schema'
import {RequestError,rpcError} from './http'

export async function adminMfa(db:Awaited<ReturnType<typeof session>>,input:unknown) {
  const action=operations['beta-admin-mfa'].parse(input)
  const access=await db.rpc('u_beta_admin_security')
  if(access.error)rpcError(access.error)
  const policy=access.data as {verified:boolean;required:boolean}
  const existing=await db.auth.mfa.listFactors()
  if(existing.error)throw new RequestError(503,'Administrator verification is temporarily unavailable.')
  const factors=existing.data.all.filter(factor=>factor.factor_type==='totp')
  if(action.action==='status')return {...policy,factors:factors.map(({id,status})=>({id,status}))}
  if(action.action==='enroll') {
    if(factors.some(f=>f.status==='verified')&&!policy.verified)throw new RequestError(403,'Verify an existing authenticator first.')
    for(const factor of factors.filter(f=>f.status==='unverified')){
      const removed=await db.auth.mfa.unenroll({factorId:factor.id})
      if(removed.error)throw new RequestError(503,'An unfinished setup could not be replaced.')
    }
    const result=await db.auth.mfa.enroll({factorType:'totp',friendlyName:'UNFOLD organizer',issuer:'UNFOLD'})
    if(result.error)throw new RequestError(503,'Authenticator setup is unavailable.')
    return {id:result.data.id,secret:result.data.totp.secret,qr:result.data.totp.qr_code}
  }
  if(!factors.some(factor=>factor.id===action.factor))throw new RequestError(403,'Authenticator unavailable.')
  const verified=await db.auth.mfa.challengeAndVerify({factorId:action.factor,code:action.code})
  if(verified.error?.status===429)throw new RequestError(429,'Wait before trying another verification code.')
  if(verified.error)throw new RequestError(400,'That verification code did not work. Try a current code.')
  return {verified:true}
}
