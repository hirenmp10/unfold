import {randomUUID} from 'node:crypto'
import type {NextRequest} from 'next/server'
import {betaEnabled} from '@/lib/beta'
import {configured,mediaBucket,session,storageService} from '@/lib/supabase-server'
import {json,RequestError,rpcError,sameOrigin,serviceError} from '@/services/http'
import {privateWebP} from '@/services/image-upload'

export async function POST(request:NextRequest) {
  try {
    if (!betaEnabled||!configured()) return json({error:'Gallery unavailable.'},404)
    sameOrigin(request)
    const db=await session()
    const {data:{user}}=await db.auth.getUser()
    if (!user) throw new RequestError(401,'Sign in to continue.')
    const current=await db.rpc('u_beta_gallery_list')
    if (current.error) rpcError(current.error)
    if (current.data.length>=4) throw new RequestError(400,'The gallery can hold up to four photos.')
    const quota=await db.rpc('u_photo_quota')
    if (quota.error) rpcError(quota.error)
    const id=randomUUID()
    const path=`${user.id}/gallery-${id}.webp`
    const service=storageService()
    const bucket=service.storage.from(mediaBucket)
    const result=await bucket.upload(path,await privateWebP(request),{contentType:'image/webp',cacheControl:'0'})
    if (result.error) throw new RequestError(503,'The photo could not be stored.')
    const saved=await service.rpc('u_beta_gallery_write',{p_member:user.id,p_id:id,p_add:true})
    if (saved.error) {
      if (['22023','42501'].includes(saved.error.code)) await bucket.remove([path])
      rpcError(saved.error)
    }
    return json({id},201)
  } catch(error) {return serviceError(error)}
}
