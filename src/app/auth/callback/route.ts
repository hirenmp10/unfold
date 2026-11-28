import { NextRequest, NextResponse } from 'next/server'
import { configured, session } from '@/lib/supabase-server'
import { hasRecentRecovery } from '@/lib/recovery'
import { privateHeaders } from '@/services/http'

export async function GET(request:NextRequest) {
  const base=process.env.APP_ORIGIN || request.nextUrl.origin
  const go=(path:string)=>NextResponse.redirect(new URL(path,base),{headers:{...privateHeaders,'Referrer-Policy':'no-referrer'}})
  const code=request.nextUrl.searchParams.get('code')
  if (code && configured()) {
    const client=await session()
    const {error}=await client.auth.exchangeCodeForSession(code)
    if (!error) {
      const {data}=await client.auth.getClaims()
      if (hasRecentRecovery(data?.claims.amr)) return go('/reset-password')
      return go('/home')
    }
  }
  return go('/login?link=expired')
}
