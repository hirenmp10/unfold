'use client'
import Link from 'next/link'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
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
  const [update,setUpdate]=useState<ServiceWorker>()
  const applying=useRef(false)
  useEffect(()=>{
    let disposed=false
    let current:ServiceWorkerRegistration|undefined
    let installing:ServiceWorker|null=null
    const stateChanged=()=>{
      if(!disposed&&navigator.serviceWorker.controller&&installing?.state==='installed')setUpdate(installing)
    }
    const found=()=>{
      installing?.removeEventListener('statechange',stateChanged)
      installing=current?.installing??null
      installing?.addEventListener('statechange',stateChanged)
    }
    const controllerChanged=()=>{if(applying.current)window.location.reload()}
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange',controllerChanged)
      void navigator.serviceWorker.register('/beta-worker.js',{updateViaCache:'none'}).then(registration=>{
        if(disposed)return
        current=registration
        if(navigator.serviceWorker.controller&&registration.waiting)setUpdate(registration.waiting)
        registration.addEventListener('updatefound',found)
        found()
      }).catch(()=>{})
    }
    const handler=(event:Event)=>{event.preventDefault();setInstall(event as InstallEvent)}
    const installed=()=>setInstall(undefined)
    window.addEventListener('beforeinstallprompt',handler)
    window.addEventListener('appinstalled',installed)
    return ()=>{
      disposed=true
      current?.removeEventListener('updatefound',found)
      installing?.removeEventListener('statechange',stateChanged)
      navigator.serviceWorker?.removeEventListener('controllerchange',controllerChanged)
      window.removeEventListener('beforeinstallprompt',handler)
      window.removeEventListener('appinstalled',installed)
    }
  },[])
  return <>
    {!online&&<div className="beta-offline" role="status">You’re offline. Reconnect to continue.</div>}
    {update&&<div className="beta-update" role="status">A new version is ready. Save any edits before updating. <Button type="button" size="small" onClick={()=>{applying.current=true;update.postMessage({type:'activate-update'})}}>Update now</Button></div>}
    {install&&<Button type="button" size="small" variant="outline" className="beta-install" onClick={()=>{
      void install.prompt().catch(()=>{})
      setInstall(undefined)
    }}>Install UNFOLD</Button>}
  </>
}

export function InstallGuide() {
  return <section className="site-width content-section section-stack">
    <h1>Install UNFOLD.</h1>
    <p>Start from this HTTPS site. UNFOLD opens to your account when your remembered session is available.</p>
    <div className="cards">
      <article className="panel"><h2>Android</h2><p>Open UNFOLD in Chrome. Use its menu to choose Install app or Add to Home screen. Keep Play Protect enabled.</p></article>
      <article className="panel"><h2>iPhone</h2><p>Open UNFOLD in Safari. Choose Share, then Add to Home Screen. If shown, enable Open as Web App. Launch UNFOLD from the new icon.</p></article>
      <article className="panel"><h2>Desktop</h2><p>Use the install icon in your browser address bar or the Install UNFOLD button when offered. The website remains available in browsers without installation support.</p></article>
    </div>
    <p>On supported devices, open Notifications from the installed app to opt into background alerts.</p>
    <Button asChild variant="outline"><Link href="/login">Log in to UNFOLD</Link></Button>
  </section>
}
