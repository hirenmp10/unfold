import {NextRequest,NextResponse} from 'next/server'
import {betaEnabled} from '@/lib/beta'
import {limitedBody,privateHeaders,RequestError,sameOrigin,serviceError} from '@/services/http'
import {runOperation} from '@/services/operations'

function minutes(entry:string|null) {
  const value=entry?.trim()
  if(!value)return null
  if(!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value))throw new RequestError(400,'Invalid quiet time.')
  return Number(value.slice(0,2))*60+Number(value.slice(3))
}

export async function POST(request:NextRequest) {
  try {
    if(!betaEnabled)throw new RequestError(404,'Unknown operation.')
    sameOrigin(request)
    if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')){
      throw new RequestError(415,'Submit the notification preferences form.')
    }
  } catch(error){return serviceError(error)}

  const redirect=(status:string)=>{
    const url=new URL('/notifications',process.env.APP_ORIGIN||request.nextUrl.origin)
    url.searchParams.set('preferences',status)
    return NextResponse.redirect(url,{status:303,headers:privateHeaders})
  }
  try {
    const form=new URLSearchParams((await limitedBody(request,2048)).toString('utf8'))
    const start=minutes(form.get('start')),end=minutes(form.get('end'))
    if((start===null)!==(end===null)||(start!==null&&start===end)){
      throw new RequestError(400,'Choose two different quiet hours or clear both.')
    }
    await runOperation('beta-push-preferences',{
      p_kinds:form.getAll('kind'),p_start:start,p_end:end,p_zone:form.get('zone'),
    },request)
    return redirect('saved')
  } catch(error) {
    if(error instanceof RequestError){
      if([401,403,413].includes(error.status))return serviceError(error)
      if(error.status===400)return redirect('invalid')
    }
    return redirect('unavailable')
  }
}
