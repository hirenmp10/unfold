import type {NextRequest} from 'next/server'
import {z} from 'zod'
import {betaEnabled} from '@/lib/beta'
import {configured,mediaBucket,session,storageService} from '@/lib/supabase-server'
import {json,privateHeaders,RequestError,rpcError,sameOrigin,serviceError} from '@/services/http'

type Context={params:Promise<{id:string}>}
const missing=()=>new Response(null,{status:404,headers:privateHeaders})

async function target(params:Context['params']) {
  if (!betaEnabled||!configured()) return null
  const {id}=await params
  if (!z.uuid().safeParse(id).success) return null
  const db=await session()
  const {data:{user}}=await db.auth.getUser()
  if (!user) return null
  const allowed=async()=>{const result=await db.rpc('u_beta_gallery_has',{p_id:id});return !result.error&&result.data===true}
  if (!await allowed()) return null
  return {id,member:user.id,allowed,path:`${user.id}/gallery-${id}.webp`}
}

export async function GET(_:NextRequest,{params}:Context) {
  try {
    const photo=await target(params)
    if (!photo) return missing()
    const object=await storageService().storage.from(mediaBucket).download(photo.path)
    if (object.error||!object.data||!await photo.allowed()) return missing()
    return new Response(object.data,{headers:{...privateHeaders,'Content-Type':'image/webp','Content-Disposition':'inline'}})
  } catch {return missing()}
}

export async function DELETE(request:NextRequest,{params}:Context) {
  try {
    sameOrigin(request)
    const photo=await target(params)
    if (!photo) return missing()
    const service=storageService()
    const removed=await service.storage.from(mediaBucket).remove([photo.path])
    if (removed.error) throw new RequestError(503,'The photo could not be removed. Try again.')
    const record=await service.rpc('u_beta_gallery_write',{p_member:photo.member,p_id:photo.id,p_add:false})
    if (record.error) rpcError(record.error)
    return json({removed:true})
  } catch(error) {return serviceError(error)}
}
