'use client'
import {useEffect,useRef,useState} from 'react'

type Challenge={
  render:(element:HTMLElement,options:{sitekey:string;action:string;callback:(token:string)=>void;'expired-callback':()=>void;'error-callback':()=>void})=>string
  remove:(id:string)=>void
}
declare global {interface Window {turnstile?:Challenge}}
let loading:Promise<Challenge>|undefined
function loadChallenge() {
  if(window.turnstile)return Promise.resolve(window.turnstile)
  loading??=new Promise<Challenge>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async=true
    script.onload=()=>window.turnstile?resolve(window.turnstile):reject(new Error('Verification unavailable'))
    script.onerror=()=>{script.remove();reject(new Error('Verification unavailable'))}
    document.head.append(script)
  }).catch(error=>{loading=undefined;throw error})
  return loading
}

export function Turnstile({sitekey,action,onToken}:{sitekey:string;action:'signup'|'waitlist';onToken:(token:string)=>void}) {
  const holder=useRef<HTMLDivElement>(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let live=true
    let id:string|undefined
    let widget:Challenge|undefined
    void loadChallenge().then(value=>{
      if(!live||!holder.current)return
      widget=value
      id=value.render(holder.current,{sitekey,action,callback:onToken,'expired-callback':()=>onToken(''),'error-callback':()=>{onToken('');setFailed(true)}})
    }).catch(()=>{if(live)setFailed(true)})
    return ()=>{live=false;if(id)widget?.remove(id)}
  },[action,onToken,sitekey])
  return <div><div ref={holder}/>{failed&&<p role="status">The verification challenge could not load. Reload this page or use an invitation.</p>}</div>
}
