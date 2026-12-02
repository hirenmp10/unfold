import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { betaEnabled } from './beta'
import { authCookieOptions,sessionOnlyCookie,sessionPreferenceOptions } from './session-cookies'
import { betaReady } from '@/services/beta-config'

export function configured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && (!betaEnabled || betaReady()))
}

export async function session(remember?:boolean) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Supabase is not configured.')
  const jar = await cookies()
  const keep=remember??!jar.has(sessionOnlyCookie)
  const secure=process.env.APP_ORIGIN?.startsWith('https:')??false
  return createServerClient(url,key,{
    cookies:{
      getAll:() => jar.getAll(),
      setAll(entries) {
        for (const {name,value,options} of entries) jar.set(name,value,authCookieOptions(options,betaEnabled,secure,keep))
      },
    },
  })
}

export async function setSessionPreference(remember:boolean) {
  const jar=await cookies()
  const options=sessionPreferenceOptions(process.env.APP_ORIGIN?.startsWith('https:')??false)
  jar.set(sessionOnlyCookie,remember?'':'1',remember?{...options,maxAge:0}:options)
}

export function storageService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('The storage service is not configured.')
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
}

export const mediaBucket = 'private-profile-media'
