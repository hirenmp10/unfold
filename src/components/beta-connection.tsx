'use client'
import {useEffect,useState,useSyncExternalStore} from 'react'
import {Button} from './ui/button'

type InstallEvent=Event & {prompt():Promise<unknown>}
function subscribe(update:()=>void) {
  window.addEventListener('online',update)
  window.addEventListener('offline',update)
  return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
}

export function BetaConnection() {
  const online=useSyncExternalStore(subscribe,()=>navigator.onLine,()=>true)
  const [install,setInstall]=useState<InstallEvent>()
  useEffect(()=>{
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/beta-worker.js').catch(()=>{})
    const handler=(event:Event)=>{event.preventDefault();setInstall(event as InstallEvent)}
    window.addEventListener('beforeinstallprompt',handler)
    return ()=>window.removeEventListener('beforeinstallprompt',handler)
  },[])
  return <>
    {!online&&<div className="beta-offline" role="status">You’re offline. Reconnect to continue.</div>}
    {install&&<Button type="button" size="small" variant="outline" className="beta-install" onClick={()=>{
      void install.prompt().catch(()=>{})
      setInstall(undefined)
    }}>Install UNFOLD</Button>}
  </>
}
