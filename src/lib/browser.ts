'use client'
import { createBrowserClient } from '@supabase/ssr'
import { createClient,type SupabaseClient } from '@supabase/supabase-js'
import { betaEnabled } from './beta'
import type { Operation } from './schema'

export class ApiError extends Error {
  constructor(public status:number,message:string) { super(message) }
}

export async function api<T>(operation:Operation, payload:unknown={}) {
  const response=await fetch(`/api/${operation}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(15000)})
    .catch(()=>{throw new ApiError(503,'Could not reach UNFOLD. Try again.')})
  return readResponse<T>(response)
}

export async function readResponse<T>(response:Response):Promise<T> {
  const unreadable=Symbol()
  const result:unknown=await response.json().catch(()=>unreadable)
  if (!response.ok) {
    const detail=result && typeof result==='object' && 'error' in result && typeof result.error==='string'
      ? result.error : 'Could not complete the request.'
    throw new ApiError(response.status,detail)
  }
  if (result===unreadable) {
    throw new ApiError(503,'The application service returned an unexpected response.')
  }
  return result as T
}

let betaClient:SupabaseClient|undefined
let realtimeToken:{accessToken:string;expiresAt:number}|undefined
let pendingToken:Promise<string>|undefined

async function fetchRealtimeToken() {
  if (realtimeToken&&realtimeToken.expiresAt>Date.now()/1000+60) return realtimeToken.accessToken
  pendingToken??=api<{accessToken:string;expiresAt:number}>('beta-realtime').then(result=>{
    realtimeToken=result
    return result.accessToken
  }).finally(()=>{pendingToken=undefined})
  return pendingToken
}

export function realtimeClient() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url||!key) return null
  if (!betaEnabled) return createBrowserClient(url,key)
  return betaClient??=createClient(url,key,{accessToken:fetchRealtimeToken})
}

export async function authenticateRealtime(client:SupabaseClient) {
  if (betaEnabled) {
    await client.realtime.setAuth()
    return true
  }
  const {data:{session}}=await client.auth.getSession()
  if (!session) return false
  await client.realtime.setAuth(session.access_token)
  return true
}

export const errorText=(error:unknown)=>error instanceof Error ? error.message : 'Something went wrong.'
