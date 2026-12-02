import 'server-only'
import { redirect } from 'next/navigation'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import type { Member } from '@/lib/model'
import { configured,session } from '@/lib/supabase-server'
import { rpcError } from './http'

export async function protectedPage(page:string) {
  if (!configured()) redirect('/login')
  const db=await session()
  const user=await db.auth.getUser()
  if (isAuthRetryableFetchError(user.error)||Number(user.error?.status)>=500) throw new Error('UNFOLD could not check your session. Try again when you’re connected.')
  if (!user.data.user) redirect('/login')
  const result=await db.rpc('u_me')
  if (result.error?.code==='42501') return null
  if (result.error) rpcError(result.error)
  const member=result.data as Member
  if ((member.deleting || member.suspended) && page!=='settings') redirect('/settings')
  if (page==='admin'&&!member.moderator) redirect('/home')
  if (member.moderator&&!member.suspended&&page!=='admin') redirect('/admin')
  if (!member.completed&&!member.deleting&&!member.suspended&&!['onboarding','settings','admin'].includes(page)) redirect('/onboarding')
  if (member.completed&&page==='onboarding') redirect('/profile')
  return {db,member}
}

export async function query<T>(db:Awaited<ReturnType<typeof session>>,procedure:string,args:Record<string,unknown>={}) {
  const result=await db.rpc(procedure,args)
  if (result.error) rpcError(result.error)
  return result.data as T
}
