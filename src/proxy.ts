import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'

export async function proxy(request:NextRequest) {
  let response=NextResponse.next({request})
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return response
  const db=createServerClient(url,key,{
    cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(entries) {
        for (const {name,value} of entries) request.cookies.set(name,value)
        response=NextResponse.next({request})
        for (const {name,value,options} of entries) response.cookies.set(name,value,{...options,sameSite:'lax',secure:process.env.APP_ORIGIN?.startsWith('https:') ?? false})
      },
    },
  })
  await db.auth.getClaims()
  response.headers.set('Cache-Control','private, no-store')
  return response
}
export const config={matcher:['/home','/onboarding','/discover','/connections','/journey/:path*','/messages','/profile','/settings','/premium','/admin']}
