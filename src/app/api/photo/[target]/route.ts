import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { mediaBucket,session,storageService } from '@/lib/supabase-server'
import { privateHeaders } from '@/services/http'

const missing=()=>new Response(null,{status:404,headers:privateHeaders})
export async function GET(request:NextRequest,{params}:{params:Promise<{target:string}>}) {
  try {
    const {target}=await params
    const match=request.nextUrl.searchParams.get('match')
    if (!z.uuid().safeParse(target).success || (match && !z.uuid().safeParse(match).success)) return missing()
    const db=await session()
    const {data:{user}}=await db.auth.getUser()
    if (!user) return missing()
    const args={p_target:target,p_match:match}
    const access=await db.rpc('u_photo_key',args)
    if (access.error || !access.data) return missing()
    const photo=await storageService().storage.from(mediaBucket).download(access.data)
    if (photo.error || !photo.data) return missing()
    const current=await db.rpc('u_photo_key',args)
    if (current.error || current.data!==access.data) return missing()
    return new Response(photo.data,{headers:{...privateHeaders,'Content-Type':'image/webp','Content-Disposition':'inline'}})
  } catch { return missing() }
}
