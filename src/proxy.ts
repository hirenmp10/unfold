import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'
import { betaEnabled } from '@/lib/beta'
import { authCookieOptions,sessionOnlyCookie } from '@/lib/session-cookies'

export async function proxy(request:NextRequest) {
  let response=NextResponse.next({request})
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return response
  const landing=request.nextUrl.pathname==='/'
  if (landing&&(!betaEnabled||!request.cookies.getAll().some(({name})=>name.startsWith('sb-')&&name.includes('-auth-token')))) return response
  const remember=!request.cookies.has(sessionOnlyCookie)
  const secure=process.env.APP_ORIGIN?.startsWith('https:')??false
  const db=createServerClient(url,key,{
    cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(entries) {
        for (const {name,value} of entries) request.cookies.set(name,value)
        response=NextResponse.next({request})
        for (const {name,value,options} of entries) response.cookies.set(name,value,authCookieOptions(options,betaEnabled,secure,remember))
      },
    },
  })
  const {data}=await db.auth.getClaims()
  if (landing&&data?.claims.sub) {
    const redirect=NextResponse.redirect(new URL('/home',request.url))
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    response=redirect
  }
  response.headers.set('Cache-Control','private, no-store')
  return response
}
export const config={matcher:['/','/home','/onboarding','/discover','/connections','/journey/:path*','/messages','/profile','/settings','/premium','/admin','/studio','/notifications','/trust']}
