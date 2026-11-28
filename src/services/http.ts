import 'server-only'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

export const privateHeaders = { 'Cache-Control':'private, no-store, max-age=0', 'Vary':'Cookie' }

export class RequestError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export const json = (value: unknown, status=200) => NextResponse.json(value,{status,headers:privateHeaders})

export function sameOrigin(request:NextRequest) {
  const origin = request.headers.get('origin')
  const expected = process.env.APP_ORIGIN ? new URL(process.env.APP_ORIGIN).origin : request.nextUrl.origin
  if (!origin || origin!==expected) throw new RequestError(403,'The request origin is invalid.')
}

export function serviceError(error: unknown) {
  if (error instanceof RequestError) return json({error:error.message},error.status)
  if (error instanceof z.ZodError) return json({error:error.issues[0]?.message ?? 'Check the submitted information.'},400)
  return json({error:'We could not complete that request. Please try again.'},500)
}

export function rpcError(error: {code?:string;message:string}) {
  if (error.code==='P0429') throw new RequestError(429,'Too many attempts. Try again in a moment.')
  if (error.code==='42501' || error.code==='PGRST301') throw new RequestError(403,'That action is unavailable for your account.')
  if (error.code==='22023') throw new RequestError(400,error.message)
  if (error.code?.startsWith('22') || error.code?.startsWith('23')) throw new RequestError(400,'Check the submitted information.')
  throw new RequestError(503,'The application service is temporarily unavailable.')
}

export async function limitedBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length'))>limit) throw new RequestError(413,'The upload exceeds the size limit.')
  const reader=request.body?.getReader()
  if (!reader) throw new RequestError(400,'Send a request body.')
  const chunks:Uint8Array[]=[]
  let length=0
  for (;;) {
    const result=await reader.read()
    if (result.done) break
    length+=result.value.byteLength
    if (length>limit) {
      await reader.cancel()
      throw new RequestError(413,'The upload exceeds the size limit.')
    }
    chunks.push(result.value)
  }
  return Buffer.concat(chunks)
}
