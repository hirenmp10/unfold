'use client'
import {useEffect,useState,useSyncExternalStore,type FormEvent} from 'react'
import {BellRing} from 'lucide-react'
import {api} from '@/lib/browser'
import {pushKinds,type PushPreferences} from '@/lib/beta-push'
import {Button} from './ui/button'
import {Feedback,useFeedback} from './feedback'

const labels={message:'Messages',interest:'Incoming interest',match:'Matches',scenario:'Shared scenarios'}
const time=(value:number|null)=>value===null?'':String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0')
const quietTime=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/
function minutes(entry:FormDataEntryValue|null) {
  const value=typeof entry==='string'?entry.trim():''
  if(!value)return null
  if(!quietTime.test(value))throw new Error('Enter both quiet hours in 24-hour HH:MM format.')
  return Number(value.slice(0,2))*60+Number(value.slice(3))
}
const subscribeToHydration=()=>()=>{}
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

export function NotificationPreferences({initial,available}:{initial:PushPreferences;available:boolean}) {
  const hydrated=useSyncExternalStore(subscribeToHydration,()=>true,()=>false)
  const [device,setDevice]=useState<'checking'|'unsupported'|'blocked'|'off'|'on'>('checking')
  const {act,busy,notice}=useFeedback()
  useEffect(()=>{
    void Promise.resolve().then(async()=>{
      if(!supported()){setDevice('unsupported');return}
      if(Notification.permission==='denied'){setDevice('blocked');return}
      const registration=await navigator.serviceWorker.getRegistration('/')
      setDevice(await registration?.pushManager.getSubscription()?'on':'off')
    }).catch(()=>setDevice('off'))
  },[])

  function enable() {
    void act(async()=>{
      const permission=await Notification.requestPermission()
      if(permission!=='granted'){if(permission==='denied')setDevice('blocked');throw new Error('Allow notifications in browser settings to continue.')}
      const {publicKey}=await api<{publicKey:string|null}>('beta-push-key')
      if(!publicKey)throw new Error('Background notifications are not configured.')
      const worker=await activeWorker()
      const prior=await worker.pushManager.getSubscription()
      const subscription=prior??await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:applicationKey(publicKey)})
      try {await api('beta-push-subscribe',subscription.toJSON())}
      catch(error){if(!prior)await subscription.unsubscribe().catch(()=>false);throw error}
      setDevice('on')
    },'Background notifications enabled on this device.')
  }
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    void act(async()=>{
      const start=minutes(form.get('start')),end=minutes(form.get('end'))
      if((start===null)!==(end===null))throw new Error('Enter both quiet hours or clear both fields.')
      if(start!==null&&start===end)throw new Error('Choose different start and end times.')
      await api('beta-push-preferences',{p_kinds:form.getAll('kind'),p_start:start,p_end:end,p_zone:form.get('zone')})
    },'Notification preferences saved.')
  }
  return <section className="panel section-stack">
    <header><h2><BellRing size={21} className="inline"/> Background notifications</h2><p>Alerts use generic text. Your messages and the sender’s name stay in the app.</p></header>
    {!available?<p>Background delivery is awaiting deployment configuration. New activity still appears here.</p>:
      device==='unsupported'?<p>This browser uses the in-app notification centre. On iPhone, open UNFOLD from its installed Home Screen app.</p>:
      device==='blocked'?<p>Notifications are blocked on this device. Your in-app activity still updates.</p>:
      <Button type="button" size="small" variant="outline" disabled={busy||device==='checking'} onClick={device==='on'?()=>void act(async()=>{await removeDeviceNotifications();setDevice('off')},'Device notifications disabled.'):enable}>
        {device==='on'?'Disable on this device':'Enable on this device'}
      </Button>}
    <form className="form-stack" onSubmit={save}>
      <fieldset><legend>Notify me about</legend><div className="option-grid">{pushKinds.map(kind=><label key={kind}><input type="checkbox" name="kind" value={kind} defaultChecked={initial.kinds.includes(kind)}/>{labels[kind]}</label>)}</div></fieldset>
      <div className="two-col">
        <label htmlFor="quiet-hours-start">Quiet hours start<input id="quiet-hours-start" name="start" disabled={!hydrated} maxLength={5} autoComplete="off" placeholder="22:00" aria-describedby="quiet-hours-format" defaultValue={time(initial.start)}/></label>
        <label htmlFor="quiet-hours-end">Quiet hours end<input id="quiet-hours-end" name="end" disabled={!hydrated} maxLength={5} autoComplete="off" placeholder="08:00" aria-describedby="quiet-hours-format" defaultValue={time(initial.end)}/></label>
      </div>
      <small id="quiet-hours-format">Use 24-hour time. Clear both fields to turn off quiet hours.</small>
      <label>Time zone<input name="zone" maxLength={90} required defaultValue={initial.zone}/><small>Use a time zone name such as Asia/Kolkata.</small></label>
      <Button type="submit" size="small" disabled={!hydrated||busy}>Save notification preferences</Button>
    </form>
    <Feedback notice={notice}/>
  </section>
}
