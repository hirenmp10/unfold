import {z} from 'zod'
export const pushKinds=['message','interest','match','scenario'] as const
export const pushKind=z.enum(pushKinds)

export function allowedPushEndpoint(value:string) {
  try {
    const url=new URL(value)
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||!url.pathname.slice(1))return false
    return url.hostname==='fcm.googleapis.com'||url.hostname==='web.push.apple.com'||
      url.hostname==='updates.push.services.mozilla.com'||url.hostname.endsWith('.notify.windows.com')
  } catch {return false}
}

export const pushSubscription=z.object({
  endpoint:z.url().max(600).refine(allowedPushEndpoint,'This push provider is unavailable.'),
  keys:z.object({p256dh:z.string().regex(/^B[A-Za-z0-9_-]{86}$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/)}),
})
export const pushPreferences=z.object({
  p_kinds:z.array(pushKind).max(4).optional(),
  p_start:z.number().int().min(0).max(1439).nullable().optional(),
  p_end:z.number().int().min(0).max(1439).nullable().optional(),
  p_zone:z.string().min(1).max(90).optional(),
})
export type PushPreferences={kinds:(typeof pushKinds)[number][];start:number|null;end:number|null;zone:string}
