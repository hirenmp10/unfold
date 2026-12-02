import 'server-only'
import webPush from 'web-push'
import {z} from 'zod'
import {pushKind,pushSubscription} from '@/lib/beta-push'
import {storageService} from '@/lib/supabase-server'

export function vapidConfig() {
  const {PUSH_VAPID_SUBJECT:subject,PUSH_VAPID_PUBLIC_KEY:publicKey,PUSH_VAPID_PRIVATE_KEY:privateKey}=process.env
  if(!subject?.match(/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/)||!publicKey?.match(/^B[A-Za-z0-9_-]{86}$/)||!privateKey?.match(/^[A-Za-z0-9_-]{43}$/))return null
  return {subject,publicKey,privateKey}
}

const batch=z.array(z.object({
  id:z.number().int().positive(),kind:pushKind,attempt:z.number().int().positive(),
  devices:z.array(pushSubscription).max(4),
})).max(10)
export async function deliverPush() {
  const config=vapidConfig()
  if(!config)return
  try {
    const db=storageService()
    const result=await db.rpc('u_beta_push_claim')
    const jobs=batch.parse(result.data)
    await Promise.all(jobs.map(async job=>{
      const expired:string[]=[]
      let retry=false
      await Promise.all(job.devices.map(async device=>{
        try {
          const body=JSON.stringify({kind:job.kind,tag:'unfold-'+job.id})
          await webPush.sendNotification(device,body,{vapidDetails:config,TTL:900,timeout:5000,urgency:'low'})
        } catch(error) {
          const status=error instanceof webPush.WebPushError?error.statusCode:undefined
          if(status===404||status===410)expired.push(device.endpoint)
          else if(!status||status===429||status>=500)retry=true
        }
      }))
      if(!retry||job.attempt>=3)await db.rpc('u_beta_push_finish',{p_id:job.id,p_attempt:job.attempt,p_expired:expired})
      else if(expired.length)await db.rpc('u_beta_push_expire',{p_endpoints:expired})
    }))
  } catch {
    console.error('unfold: push delivery could not process the notification queue')
  }
}
