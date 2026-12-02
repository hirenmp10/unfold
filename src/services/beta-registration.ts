import 'server-only'
import { createHash,randomBytes } from 'node:crypto'
import { z } from 'zod'
import { registration } from '@/lib/schema'
import { session,storageService } from '@/lib/supabase-server'
import {sendInvite} from './invite-mail'
import { RequestError,rpcError } from './http'

const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
const admission=registration.extend({invitation:z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/,'Enter your invitation code.')})

export async function redeemBetaInvitation(input:unknown) {
  const {email,password,birth_date,adult,privacy,invitation}=admission.parse(input)
  const normalized=email.toLowerCase()
  const service=storageService()
  const inviteDigest=digest(invitation)
  const pending=await service.rpc('u_beta_invite_pending',{p_digest:inviteDigest,p_email:normalized})
  if (pending.error) rpcError(pending.error)
  const unavailable=()=>new RequestError(400,'This invitation is unavailable. Ask the beta organizer for a new one.')
  if (!pending.data) throw unavailable()
  const created=await service.auth.admin.createUser({
    email:normalized,password,email_confirm:true,
    user_metadata:{birth_date,adult,privacy},
    app_metadata:{unfold_beta_invite_digest:inviteDigest},
  })
  if (created.error?.status===429) throw new RequestError(429,'Too many requests. Try again later.')
  if (created.error) throw unavailable()
  // A failed session exchange leaves a usable, verified account. The person can log in normally.
  const login=await (await session()).auth.signInWithPassword({email:normalized,password})
  return {signedIn:!login.error}
}

export async function issueBetaInvitation(db:Awaited<ReturnType<typeof session>>,input:unknown) {
  const {email,deliver}=z.object({email:z.email().max(254),deliver:z.boolean().optional()}).parse(input)
  const code=randomBytes(32).toString('base64url')
  const {error}=await db.rpc('u_beta_invite_create',{p_email:email.toLowerCase(),p_digest:digest(code)})
  if (error) rpcError(error)
  return {code,delivered:deliver===true&&await sendInvite(email,code)}
}
