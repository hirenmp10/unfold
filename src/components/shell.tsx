'use client'
import Link from 'next/link'
import { Bell, Compass, HeartHandshake, House, LogOut, MessageCircle, Settings, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { betaEnabled } from '@/lib/beta'
import { api,ApiError } from '@/lib/browser'
import { useCallback,useEffect,useState } from 'react'
import type { Member } from '@/lib/model'
import {removeDeviceNotifications} from './notification-preferences'
import { ThemeButton } from './theme'
import { Brand } from './wordmark'
import { Button } from './ui/button'
import { Feedback,useFeedback } from './feedback'
import { Bloom } from './bloom'
import { AccountRefresh,useAccountRefresh } from './account-refresh'

const links=[['Home','/home',House],['Discover','/discover',Compass],['Connections','/connections',HeartHandshake],['Messages','/messages',MessageCircle],['Profile','/profile',UserRound],['Settings','/settings',Settings],['Plus','/premium',Sparkles]] as const

export function AppShell({member,page,children}:{member:Member;page:string;children:React.ReactNode}) {
  const {busy,notice,act}=useFeedback()
  const [unread,setUnread]=useState(0)
  const nav=member.suspended||member.deleting?[['Settings','/settings',Settings] as const]:member.moderator?[['Moderation','/admin',ShieldCheck] as const]:member.completed?links:[['Profile setup','/onboarding',UserRound] as const]
  const accountHome=member.suspended||member.deleting?'/settings':member.moderator?'/admin':member.completed?'/home':'/onboarding'
  const syncAccount=useCallback(async()=>{
    try {
      const latest=await api<{unread:number;restricted:boolean}>('beta-unread')
      setUnread(latest.unread)
      if (navigator.setAppBadge && navigator.clearAppBadge) {
        await (latest.unread ? navigator.setAppBadge(latest.unread) : navigator.clearAppBadge()).catch(()=>{})
      }
      if (latest.restricted&&page!=='/settings') window.location.replace('/settings')
    } catch(error) {
      if (error instanceof ApiError&&error.status===401) window.location.replace('/login')
    }
  },[page])
  useAccountRefresh(syncAccount,20000,betaEnabled&&!member.moderator&&!member.suspended&&!member.deleting)
  useEffect(()=>{
    if (betaEnabled&&(member.moderator||member.suspended||member.deleting)) void navigator.clearAppBadge?.().catch(()=>{})
  },[member.moderator,member.suspended,member.deleting])
  function logout() {
    void act(async()=>{
      if(betaEnabled)await removeDeviceNotifications().catch(()=>{})
      await api('logout')
      await navigator.clearAppBadge?.().catch(()=>{})
      try { sessionStorage.removeItem(`unfold-onboarding-${member.id}`) } catch {}
      window.location.replace('/login')
    })
  }
  return <div className={betaEnabled&&member.completed&&!member.moderator&&!member.suspended&&!member.deleting?"shell shell-beta":"shell"}>
    {betaEnabled&&<AccountRefresh member={member.id}/>}
    <aside className="side">
      <Brand href={accountHome}/>
      <nav className="app-nav" aria-label="Your account">{nav.map(([label,href,Icon])=><Link key={href} href={href} data-secondary={href==='/settings'||href==='/premium'?'true':undefined} aria-current={page===href?'page':undefined}><Icon size={18} aria-hidden="true"/><span>{label}</span></Link>)}</nav>
      <div className="side-bottom">{member.is_demo&&<small><ShieldCheck size={15}/> Fictional demo cohort</small>}<Link href="/support">Support</Link></div>
    </aside>
    <div className="app-main"><header className="app-top"><Brand href={accountHome}/>{betaEnabled&&member.completed&&!member.moderator&&!member.suspended&&!member.deleting&&<>
      <Button asChild variant="ghost" size="small" className="icon-button"><Link href="/studio" aria-label="Studio"><Sparkles size={18}/></Link></Button>
      <Button asChild variant="ghost" size="small" className="icon-button"><Link className="header-notifications" href="/notifications" aria-label={unread?'Notifications, '+unread+' unread messages':'Notifications'}><Bell size={18}/>{unread>0&&<span className="header-badge" aria-hidden="true">{unread>99?'99+':unread}</span>}</Link></Button>
      <Button asChild variant="ghost" size="small" className="icon-button beta-mobile-settings"><Link href="/settings" aria-label="Settings"><Settings size={18}/></Link></Button>
      </>}<ThemeButton/><Button size="small" variant="ghost" className="shell-logout" aria-label="Log out" onClick={logout} disabled={busy}><LogOut size={15}/> <span>Log out</span></Button></header>
      <main className="app-content" id="main"><Feedback notice={notice}/>{children}</main>
    </div>
  </div>
}

export function PageHeading({title,children}:{title:string;children?:React.ReactNode}) {
  return <div className="page-heading"><Bloom className="heading-bloom"/><h1>{title}</h1>{children&&<p>{children}</p>}</div>
}
