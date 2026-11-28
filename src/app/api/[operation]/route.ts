import type { NextRequest } from 'next/server'
import {operations,type Operation} from '@/lib/schema'
import {configured} from '@/lib/supabase-server'
import {json,limitedBody,RequestError,sameOrigin,serviceError} from '@/services/http'
import {runOperation} from '@/services/operations'

export async function POST(request:NextRequest,{params}:{params:Promise<{operation:string}>}) {
  try {
    const {operation}=await params
    if (!Object.hasOwn(operations,operation)) throw new RequestError(404,'Unknown operation.')
    sameOrigin(request)
    if (!configured()) throw new RequestError(503,'Supabase setup is required before using accounts.')
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new RequestError(415,'Send JSON.')
    const body=await limitedBody(request,16_384)
    let value:unknown
    try { value=JSON.parse(body.toString()) } catch { throw new RequestError(400,'Check the submitted information.') }
    return json(await runOperation(operation as Operation,value,request))
  } catch(error) { return serviceError(error) }
}
