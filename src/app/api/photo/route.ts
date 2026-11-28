import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { NextRequest } from 'next/server'
import { mediaBucket,session,storageService } from '@/lib/supabase-server'
import { json,limitedBody,RequestError,rpcError,sameOrigin,serviceError } from '@/services/http'

async function update(request:NextRequest,remove:boolean) {
  try {
    sameOrigin(request)
    const db=await session()
    const {data:{user}}=await db.auth.getUser()
    if (!user) throw new RequestError(401,'Sign in to continue.')
    const active=await db.rpc('u_me')
    if (active.error) rpcError(active.error)
    if (active.data?.moderator || active.data?.suspended || active.data?.deleting) throw new RequestError(403,'Photos are unavailable for this account.')
    if (active.data?.is_demo) throw new RequestError(403,'Shared evaluator portraits are managed by the operator.')
    const service=storageService()
    const bucket=service.storage.from(mediaBucket)
    const version=remove ? null : randomUUID()
    const path=version ? `${user.id}/${version}.webp` : null
    if (path) {
      const rate=await db.rpc('u_photo_quota')
      if (rate.error) rpcError(rate.error)
      const type=request.headers.get('content-type')
      if (!type || !['image/jpeg','image/png','image/webp'].includes(type)) throw new RequestError(415,'Choose a JPEG, PNG or WebP image.')
      const body=await limitedBody(request,4*1024*1024)
      let image:Buffer
      try {
        const source=sharp(body,{limitInputPixels:16_000_000})
        const metadata=await source.metadata()
        if (!metadata.format || !['jpeg','png','webp'].includes(metadata.format) || (metadata.pages ?? 1)>1) throw new Error('Unsupported photo')
        image=await source.rotate().resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer()
      } catch { throw new RequestError(400,'Choose a valid still image under 16 megapixels.') }
      const uploaded=await bucket.upload(path,image,{contentType:'image/webp',cacheControl:'0'})
      if (uploaded.error) throw new RequestError(503,'The photo could not be stored.')
    }
    const result=await service.rpc('u_set_media',{p_user:user.id,p_version:version})
    if (result.error) {
      // A transport failure can occur after the database committed the pointer.
      // Only remove the new object for an explicit database rejection.
      if (path && result.error.code==='42501') await bucket.remove([path])
      rpcError(result.error)
    }
    if (result.data) {
      const retired=await bucket.remove([`${user.id}/${result.data}.webp`])
      if (retired.error) console.error('unfold: retired photo cleanup failed')
    }
    return json({has_photo:!remove})
  } catch(error) { return serviceError(error) }
}
export const POST=(request:NextRequest)=>update(request,false)
export const DELETE=(request:NextRequest)=>update(request,true)
