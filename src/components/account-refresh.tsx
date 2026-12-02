'use client'
import {useEffect} from 'react'
import type {RealtimeChannel} from '@supabase/supabase-js'
import {betaEnabled} from '@/lib/beta'
import {authenticateRealtime,realtimeClient} from '@/lib/browser'

const revisionEvent='unfold-account-revision'

// One filtered subscription per account shell. The event contains no member data.
export function AccountRefresh({member}:{member:string}) {
  useEffect(()=>{
    if (!betaEnabled) return
    const client=realtimeClient()
    if (!client) return
    let channel:RealtimeChannel|undefined
    let closed=false
    const notify=()=>window.dispatchEvent(new Event(revisionEvent))
    const connect=async()=>{
      if (closed||channel||!await authenticateRealtime(client)||closed||channel) return
      channel=client.channel(`account-${member}`)
        .on('postgres_changes',{event:'*',schema:'public',table:'beta_refresh',filter:`member=eq.${member}`},notify)
        .subscribe(status=>{if(status==='SUBSCRIBED') notify()})
    }
    const reconnect=()=>void connect().catch(()=>{})
    reconnect()
    window.addEventListener('online',reconnect)
    return ()=>{
      closed=true
      window.removeEventListener('online',reconnect)
      if (channel) void client.removeChannel(channel)
    }
  },[member])
  return null
}

export function useAccountRefresh(refresh:()=>Promise<unknown>,interval=15000,enabled=betaEnabled,city?:string) {
  useEffect(()=>{
    if (!enabled) return
    let closed=false
    let running=false
    let followUp=false
    let debounce:number|undefined
    let cityChannel:RealtimeChannel|undefined
    const client=city?realtimeClient():null
    const update=async()=>{
      if (closed||document.hidden||!navigator.onLine) return
      if (running) {followUp=true;return}
      running=true
      try {await refresh()} catch {}
      finally {
        running=false
        if (followUp&&!closed) {followUp=false;schedule()}
      }
    }
    const schedule=()=>{
      window.clearTimeout(debounce)
      debounce=window.setTimeout(()=>void update(),100)
    }
    const connectCity=async()=>{
      if (!city||!client||closed||cityChannel||!await authenticateRealtime(client)||closed||cityChannel) return
      cityChannel=client.channel(`discover-${city}`)
        .on('postgres_changes',{event:'*',schema:'public',table:'beta_discovery_updates',filter:`city=eq.${city}`},schedule)
        .subscribe(status=>{if(status==='SUBSCRIBED')schedule()})
    }
    const reconnect=()=>{schedule();void connectCity().catch(()=>{})}
    void connectCity().catch(()=>{})
    const poll=window.setInterval(schedule,interval)
    window.addEventListener(revisionEvent,schedule)
    window.addEventListener('online',reconnect)
    document.addEventListener('visibilitychange',schedule)
    return ()=>{
      closed=true
      window.clearTimeout(debounce)
      window.clearInterval(poll)
      window.removeEventListener(revisionEvent,schedule)
      window.removeEventListener('online',reconnect)
      if(client&&cityChannel) void client.removeChannel(cityChannel)
      document.removeEventListener('visibilitychange',schedule)
    }
  },[enabled,interval,refresh,city])
}
