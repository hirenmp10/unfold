import 'server-only'

export function matchesBetaTarget(apiValue:string|undefined,originValue:string|undefined,ref:string|undefined) {
  try {
    const api=new URL(apiValue??'')
    const origin=new URL(originValue??'')
    if ([api,origin].some(url=>url.pathname!=='/'||url.search||url.hash||url.username||url.password)) return false
    const local=(url:URL)=>['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    if (local(api) && local(origin)) return ['http:','https:'].includes(api.protocol) && ['http:','https:'].includes(origin.protocol)
    return Boolean(ref && /^[a-z0-9]{20}$/.test(ref) && ref!=='psjxbupmotlqzqqqysso'
      && api.origin===`https://${ref}.supabase.co` && origin.protocol==='https:'
      && origin.hostname!=='unfold-azure-one.vercel.app')
  } catch {
    return false
  }
}

export const betaReady=()=>matchesBetaTarget(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.APP_ORIGIN,process.env.SUPABASE_BETA_PROJECT_REF)
export const betaRecovery=()=>process.env.BETA_SMTP_CONFIGURED==='true'
