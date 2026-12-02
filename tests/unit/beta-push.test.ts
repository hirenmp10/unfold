import {createECDH,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import webPush from 'web-push'
import {describe,expect,it,vi} from 'vitest'
import {allowedPushEndpoint,pushSubscription} from '@/lib/beta-push'

describe('private background notifications',()=>{
  it('validates a supported device and signs an encrypted request with synthetic VAPID keys',()=>{
    const ecdh=createECDH('prime256v1')
    ecdh.generateKeys()
    const device=pushSubscription.parse({
      endpoint:'https://fcm.googleapis.com/fcm/send/synthetic',
      keys:{p256dh:ecdh.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')},
    })
    const request=webPush.generateRequestDetails(device,JSON.stringify({kind:'message',tag:'unfold-1'}),{
      vapidDetails:{subject:'mailto:synthetic@example.com',...webPush.generateVAPIDKeys()},TTL:900,
    })
    expect(request.headers['Content-Encoding']).toBe('aes128gcm')
    expect(request.headers.Authorization).toMatch(/^vapid /)
    expect(request.body?.includes(Buffer.from('unfold-1'))).toBe(false)
    for(const value of ['http://fcm.googleapis.com/token','https://fcm.googleapis.com.untrusted.test/a','https://token@fcm.googleapis.com/a','https://localhost/a'])
      expect(allowedPushEndpoint(value)).toBe(false)
  })

  it('uses generic preview text and an authoritative unread badge in the service-worker handler',async()=>{
    const handlers=new Map<string,(event:unknown)=>void>()
    const showNotification=vi.fn().mockResolvedValue(undefined)
    const setAppBadge=vi.fn().mockResolvedValue(undefined)
    const clearAppBadge=vi.fn().mockResolvedValue(undefined)
    const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({unread:2})})
    vm.runInNewContext(readFileSync('public/beta-worker.js','utf8'),{
      fetch,self:{addEventListener:(event:string,handler:(event:unknown)=>void)=>handlers.set(event,handler),
        registration:{showNotification},navigator:{setAppBadge,clearAppBadge}},
    })
    async function dispatch(payload:unknown) {
      let work:Promise<unknown>|undefined
      handlers.get('push')?.({data:{json:()=>payload},waitUntil:(promise:Promise<unknown>)=>{work=promise}})
      await work
    }
    await dispatch({kind:'message',tag:'unfold-7',body:'Synthetic private message sent by a known person'})
    expect(showNotification).toHaveBeenCalledExactlyOnceWith('UNFOLD',expect.objectContaining({body:'You have a new message.',tag:'unfold-7'}))
    expect(setAppBadge).toHaveBeenCalledWith(2)
    expect(fetch).toHaveBeenCalledWith('/api/beta-unread',expect.objectContaining({cache:'no-store'}))
    await dispatch({kind:'unknown',tag:'unfold-8'})
    expect(showNotification).toHaveBeenCalledTimes(1)
  })
})
