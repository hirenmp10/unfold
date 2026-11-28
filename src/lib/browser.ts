'use client'
import { createBrowserClient } from '@supabase/ssr'
import type { Operation } from './schema'

export class ApiError extends Error {
  constructor(public status:number,message:string) { super(message) }
}

export async function api<T>(operation:Operation, payload:unknown={}) {
  const response=await fetch(`/api/${operation}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'})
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

export function realtimeClient() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  return url && key ? createBrowserClient(url,key) : null
}

export const errorText=(error:unknown)=>error instanceof Error ? error.message : 'Something went wrong.'
