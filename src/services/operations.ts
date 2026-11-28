import 'server-only'
import { NextRequest } from 'next/server'
import { operations, type Operation } from '@/lib/schema'
import { mediaBucket, session, storageService } from '@/lib/supabase-server'
import { RequestError, rpcError } from './http'

export async function runOperation(name:Operation, input:unknown, request:NextRequest) {
  const db=await session()
  const callback=new URL('/auth/callback',process.env.APP_ORIGIN || request.nextUrl.origin)
  if (name==='login') {
    const result=await db.auth.signInWithPassword(operations.login.parse(input))
    if (result.error?.status===429) throw new RequestError(429,'Too many sign-in attempts. Try again later.')
    if (result.error) throw new RequestError(401,'Check your email and password and try again.')
    return {signedIn:true}
  }
  if (name==='register') {
    const {email,password,birth_date,adult,privacy}=operations.register.parse(input)
    const result=await db.auth.signUp({email,password,options:{data:{birth_date,adult,privacy},emailRedirectTo:callback.href}})
    if (result.error?.status===429) throw new RequestError(429,'Too many sign-up attempts. Try again later.')
    if (result.error) throw new RequestError(400,'Could not register with those details. Check the email and password or try signing in.')
    return {signedIn:Boolean(result.data.session)}
  }
  if (name==='forgot') {
    callback.searchParams.set('next','reset-password')
    const {email}=operations.forgot.parse(input)
    const result=await db.auth.resetPasswordForEmail(email,{redirectTo:callback.href})
    if (result.error?.status===429) throw new RequestError(429,'Wait before requesting another reset link.')
    if (result.error && (result.error.status ?? 0)>=500) throw new RequestError(503,'Email delivery is temporarily unavailable.')
    return {}
  }
  if (name==='reset') {
    const result=await db.auth.updateUser(operations.reset.parse(input))
    if (result.error) throw new RequestError(400,'Request a new reset link and choose a different password.')
    await db.auth.signOut({scope:'others'})
    return {}
  }
  if (name==='logout') {
    await db.auth.signOut({scope:'local'})
    return {}
  }
  const {data:{user}}=await db.auth.getUser()
  if (!user) throw new RequestError(401,'Sign in to continue.')
  if (name==='delete') {
    operations.delete.parse(input)
    const service=storageService()
    const prepared=await db.rpc('u_prepare_delete')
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
  return name==='export' ? {email:user.email,...data} : data
}
