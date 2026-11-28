import { NextRequest, NextResponse } from 'next/server'
import { configured, session } from '@/lib/supabase-server'

export async function GET(request:NextRequest) {
  const base=process.env.APP_ORIGIN || request.nextUrl.origin
  const code=request.nextUrl.searchParams.get('code')
  if (code && configured()) {
    const client=await session()
    const {error}=await client.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(request.nextUrl.searchParams.get('next')==='reset-password'?'/reset-password':'/home',base))
  }
  return NextResponse.redirect(new URL('/login?link=expired',base))
}
