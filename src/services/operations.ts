import 'server-only'
import { after, NextRequest } from 'next/server'
import {adminMfa} from './beta-mfa'
import {deliverPush,vapidConfig} from './push-delivery'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { operations, type Operation } from '@/lib/schema'
import { hasRecentRecovery } from '@/lib/recovery'
import { demoAccounts } from '@/lib/options'
import { evaluatorOnly } from '@/lib/evaluator'
import { betaEnabled } from '@/lib/beta'
import { betaAssistant,betaRanking } from './beta-ai'
import { betaRecovery } from './beta-config'
import {betaGoogle,betaRegister,joinBetaWaitlist,limitBetaAuth} from './beta-access'
import { issueBetaInvitation } from './beta-registration'
import { mediaBucket, session, setSessionPreference, storageService } from '@/lib/supabase-server'
import { RequestError, rpcError } from './http'

export async function runOperation(name:Operation, input:unknown, request:NextRequest) {
  const callback=new URL('/auth/callback',process.env.APP_ORIGIN || request.nextUrl.origin)
  if (name==='login') {
    const {email,password,remember}=operations.login.parse(input)
    if(betaEnabled)await Promise.all([limitBetaAuth(request,'login',email),limitBetaAuth(request,'login-network')])
    const db=await session(remember)
    const result=await db.auth.signInWithPassword({email,password})
    if (result.error?.status===429) throw new RequestError(429,'Too many sign-in attempts. Try again later.')
    if (isAuthRetryableFetchError(result.error)||Number(result.error?.status)>=500) throw new RequestError(503,'Sign-in is temporarily unavailable. Try again in a moment.')
    if (result.error) throw new RequestError(401,'Check your email and password and try again.')
    if (betaEnabled) await setSessionPreference(remember)
    return {signedIn:true}
  }
  const db=await session()
  if (name==='beta-google'||name==='beta-waitlist') {
    if(!betaEnabled)throw new RequestError(404,'Unknown operation.')
    if(name==='beta-google'){
      const {remember}=operations[name].parse(input)
      const redirect=await betaGoogle(await session(remember),request,callback)
      await setSessionPreference(remember)
      return redirect
    }
    return joinBetaWaitlist(request,input)
  }
  if (name==='register') {
    if (betaEnabled) return betaRegister(db,request,callback,input)
    if (evaluatorOnly) throw new RequestError(403,'This evaluation uses the fictional demo accounts.')
    const {email,password,birth_date,adult,privacy}=operations.register.parse(input)
    const result=await db.auth.signUp({email,password,options:{data:{birth_date,adult,privacy},emailRedirectTo:callback.href}})
    if (result.error?.status===429) throw new RequestError(429,'Too many sign-up attempts. Try again later.')
    if (result.error) throw new RequestError(400,'Could not register with those details. Check the email and password or try signing in.')
    return {signedIn:Boolean(result.data.session)}
  }
  if (name==='forgot') {
    if (betaEnabled&&!betaRecovery()) throw new RequestError(503,'Email recovery is unavailable in this beta. Contact the organizer for account support.')
    callback.searchParams.set('next','reset-password')
    const {email}=operations.forgot.parse(input)
    if(betaEnabled)await limitBetaAuth(request,'recover',email)
    if (demoAccounts.some(account=>account.email===email.toLowerCase())) return {}
    const result=await db.auth.resetPasswordForEmail(email,{redirectTo:callback.href})
    if (result.error?.status===429) throw new RequestError(429,'Wait before requesting another reset link.')
    if (result.error && (result.error.status ?? 0)>=500) throw new RequestError(503,'Email delivery is temporarily unavailable.')
    return {}
  }
  if (name==='reset') {
    const payload=operations.reset.parse(input)
    const {data}=await db.auth.getClaims()
    if (!hasRecentRecovery(data?.claims.amr)) {
      throw new RequestError(403,'Open a recent UNFOLD password recovery link before choosing a password.')
    }
    const result=await db.auth.updateUser(payload)
    if (result.error) throw new RequestError(400,'Request a new reset link and choose a different password.')
    const signedOut=await db.auth.signOut({scope:'global'})
    if (signedOut.error) console.error('unfold: auth session revocation failed after password reset')
    return {}
  }
  if (name==='logout') {
    const signedOut=await db.auth.signOut({scope:'local'})
    if (signedOut.error) throw new RequestError(503,'Could not sign out. Try again.')
    if (betaEnabled) await setSessionPreference(true)
    return {}
  }
  const {data:{user},error:authError}=await db.auth.getUser()
  if (isAuthRetryableFetchError(authError)||Number(authError?.status)>=500) throw new RequestError(503,'Could not verify your session. Try again in a moment.')
  if (!user) throw new RequestError(401,'Sign in to continue.')
  if (name.startsWith('beta-')) {
    if (!betaEnabled) throw new RequestError(404,'Unknown operation.')
    if (name==='beta-realtime') {
      operations[name].parse(input)
      const {data}=await db.auth.getSession()
      if (data.session?.user.id!==user.id) throw new RequestError(401,'Sign in to continue.')
      return {accessToken:data.session.access_token,expiresAt:data.session.expires_at}
    }
    if (name==='beta-push-key') {
      operations[name].parse(input)
      return {publicKey:vapidConfig()?.publicKey??null}
    }
    if (name==='beta-push-subscribe') {
      if(!vapidConfig())throw new RequestError(503,'Background notifications are unavailable.')
      const subscription=operations[name].parse(input)
      const result=await storageService().rpc('u_beta_push_bind',{
        p_member:user.id,p_endpoint:subscription.endpoint,p_p256dh:subscription.keys.p256dh,p_auth:subscription.keys.auth,
      })
      if(result.error)rpcError(result.error)
      return {}
    }
    if (name==='beta-admin-mfa') return adminMfa(db,input)
    if (name==='beta-assistant') return betaAssistant(db,user.id,input)
    if (name==='beta-rank') {
      operations[name].parse(input)
      return betaRanking(db,user.id)
    }
    if (name==='beta-invite-create') return issueBetaInvitation(db,input)
    const {data,error}=await db.rpc('u_'+name.replaceAll('-','_'),operations[name].parse(input))
    if (error) rpcError(error)
    return data
  }
  if (name==='plan'&&betaEnabled) throw new RequestError(403,'Beta access is managed by the organizer.')
  if (name==='delete') {
    operations.delete.parse(input)
    const service=storageService()
    const prepared=await service.rpc('u_prepare_delete',{p_user:user.id})
    if (prepared.error) rpcError(prepared.error)
    const bucket=service.storage.from(mediaBucket)
    let objects
    do {
      const listed=await bucket.list(user.id,{limit:100})
      if (listed.error) throw new RequestError(503,'Deletion is paused. Try again to finish removing your account.')
      objects=listed.data
      if (objects.length) {
        const removed=await bucket.remove(objects.map(object=>`${user.id}/${object.name}`))
        if (removed.error) throw new RequestError(503,'Deletion is paused. Try again to finish removing your account.')
      }
    } while (objects.length===100)
    const deleted=await service.auth.admin.deleteUser(user.id)
    if (deleted.error) throw new RequestError(503,'Deletion is paused. Try again to finish removing your account.')
    await db.auth.signOut({scope:'local'})
    return {}
  }
  const payload=name==='save-profile' ? {p_data:operations['save-profile'].parse(input)} : operations[name].parse(input)
  const procedure=name==='save-profile' ? 'u_save_profile' : `u_${name}`
  const {data,error}=await db.rpc(procedure,payload)
  if (error) rpcError(error)
  if (betaEnabled&&vapidConfig()&&['send','decide','progress'].includes(name))after(deliverPush)
  if (name==='export'&&betaEnabled) {
    const bio=await db.rpc('u_beta_bio')
    // A pending deletion may already have disabled profile edits.
    if (bio.error && bio.error.code!=='42501') rpcError(bio.error)
    return {email:user.email,...data,bio:bio.data??''}
  }
  return name==='export' ? {email:user.email,...data} : data
}
