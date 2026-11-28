'use client'
import { createBrowserClient } from '@supabase/ssr'
import type { Operation } from './schema'

export class ApiError extends Error {
  constructor(public status:number,message:string) { super(message) }
}

export async function api<T>(operation:Operation, payload:unknown={}) {
  const response=await fetch(`/api/${operation}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'})
  const result=await response.json()
  if (!response.ok) throw new ApiError(response.status,result.error || 'Could not complete the request.')
  return result as T
}

export function realtimeClient() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  return url && key ? createBrowserClient(url,key) : null
}

export const errorText=(error:unknown)=>error instanceof Error ? error.message : 'Something went wrong.'
