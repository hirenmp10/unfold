'use client'
import {useEffect,useState} from 'react'
import {BellRing} from 'lucide-react'
import {api} from '@/lib/browser'
import {Button} from './ui/button'
import {Feedback,useFeedback} from './feedback'

const supported=()=>typeof window!=='undefined'&&'PushManager' in window&&'serviceWorker' in navigator&&'Notification' in window
function applicationKey(key:string) {
  return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),char=>char.charCodeAt(0))
}

async function activeWorker() {
  const registration=await navigator.serviceWorker.getRegistration('/')
  if(registration?.active)return registration
  return Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>{
    window.setTimeout(()=>reject(new Error('Reload once to finish installing the app worker.')),8000)
  })])
}
export async function removeDeviceNotifications() {
  if(!supported())return
  const registration=await navigator.serviceWorker.getRegistration('/')
  const subscription=await registration?.pushManager.getSubscription()
  if(subscription){
    try {await api('beta-push-unbind',{p_endpoint:subscription.endpoint})}
    finally {await subscription.unsubscribe()}
  }
}

export function NotificationPreferences({publicKey}:{publicKey:string|null}) {
  const [device,setDevice]=useState<'checking'|'unsupported'|'blocked'|'off'|'on'|'unavailable'>('checking')
  const [worker,setWorker]=useState<ServiceWorkerRegistration>()
  const [current,setCurrent]=useState<PushSubscription|null>(null)
  const {act,busy,notice}=useFeedback()
  useEffect(()=>{
    if(!publicKey)return
    let disposed=false
    const initialise=async()=>{
      if(!supported()){if(!disposed)setDevice('unsupported');return}
      if(Notification.permission==='denied'){if(!disposed)setDevice('blocked');return}
      const registration=await activeWorker()
      const subscription=await registration.pushManager.getSubscription()
      if(disposed)return
      setWorker(registration)
      setCurrent(subscription)
      setDevice(subscription?'on':'off')
    }
    void initialise().catch(()=>{if(!disposed)setDevice('unavailable')})
    return ()=>{disposed=true}
  },[publicKey])

  function enable() {
    if(!worker||!publicKey)return
    void act(async()=>{
      const permission=await Notification.requestPermission()
      if(permission!=='granted'){if(permission==='denied')setDevice('blocked');throw new Error('Allow notifications in browser settings to continue.')}
      const subscription=current??await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:applicationKey(publicKey)})
      try {await api('beta-push-subscribe',subscription.toJSON())}
      catch(error){if(!current)await subscription.unsubscribe().catch(()=>false);throw error}
      setCurrent(subscription)
      setDevice('on')
    },'Background notifications enabled on this device.')
  }
  return <section className="panel section-stack">
    <header><h2><BellRing size={21} className="inline"/> Background notifications</h2><p>Alerts use generic text. Your messages and the sender’s name stay in the app.</p></header>
    {!publicKey?<p>Background delivery is awaiting deployment configuration. New activity still appears here.</p>:
      device==='unsupported'?<p>This browser uses the in-app notification centre. On iPhone, open UNFOLD from its installed Home Screen app.</p>:
      device==='blocked'?<p>Notifications are blocked on this device. Your in-app activity still updates.</p>:
      device==='unavailable'?<p>The installed app could not finish preparing background notifications. Reload to try again.</p>:
      <Button type="button" size="small" variant="outline" disabled={busy||device==='checking'} onClick={device==='on'?()=>void act(async()=>{await removeDeviceNotifications();setCurrent(null);setDevice('off')},'Device notifications disabled.'):enable}>
        {device==='on'?'Disable on this device':'Enable on this device'}
      </Button>}
    <Feedback notice={notice}/>
  </section>
}
