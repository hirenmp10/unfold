import type { CookieOptions } from '@supabase/ssr'

export const sessionOnlyCookie='unfold-session-only'
export const rememberedSeconds=30*24*60*60

export function authCookieOptions(options:CookieOptions,beta:boolean,secure:boolean,remember:boolean):CookieOptions {
  const base={...options,sameSite:'lax' as const,secure}
  if (!beta) return base
  // Supabase sends zero Max-Age to delete stale chunks. Keep deletion effective.
  if (options.maxAge===0) return {...base,httpOnly:true}
  if (remember) return {...base,httpOnly:true,maxAge:rememberedSeconds}
  delete base.maxAge
  delete base.expires
  return {...base,httpOnly:true}
}

export function sessionPreferenceOptions(secure:boolean) {
  return {path:'/',httpOnly:true,sameSite:'lax' as const,secure}
}
