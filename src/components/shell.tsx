'use client'
import Link from 'next/link'
import { Bell, Compass, HeartHandshake, House, LogOut, MessageCircle, Settings, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { betaEnabled } from '@/lib/beta'
import { api } from '@/lib/browser'
import type { Member } from '@/lib/model'
import { ThemeButton } from './theme'
import { Brand } from './wordmark'
import { Button } from './ui/button'
import { Feedback,useFeedback } from './feedback'
import { Bloom } from './bloom'

const links=[['Home','/home',House],['Discover','/discover',Compass],['Connections','/connections',HeartHandshake],['Messages','/messages',MessageCircle],['Profile','/profile',UserRound],['Settings','/settings',Settings],['Plus','/premium',Sparkles]] as const

export function AppShell({member,page,children}:{member:Member;page:string;children:React.ReactNode}) {
  const {busy,notice,act}=useFeedback()
  const nav=member.suspended||member.deleting?[['Settings','/settings',Settings] as const]:member.moderator?[['Moderation','/admin',ShieldCheck] as const]:member.completed?links:[['Profile setup','/onboarding',UserRound] as const]
  function logout() {
    void act(async()=>{
      await api('logout')
      try { sessionStorage.removeItem(`unfold-onboarding-${member.id}`) } catch {}
      window.location.replace('/login')
    })
  }
  return <div className="shell">
    <aside className="side">
      <Brand/>
      <nav className="app-nav" aria-label="Your account">{nav.map(([label,href,Icon])=><Link key={href} href={href} aria-current={page===href?'page':undefined}><Icon size={18} aria-hidden="true"/><span>{label}</span></Link>)}</nav>
      <div className="side-bottom">{member.is_demo&&<small><ShieldCheck size={15}/> Fictional demo cohort</small>}<Link href="/support">Support</Link></div>
    </aside>
    <div className="app-main"><header className="app-top"><Brand/>{betaEnabled&&member.completed&&!member.moderator&&!member.suspended&&!member.deleting&&<>
      <Button asChild variant="ghost" size="small" className="icon-button"><Link href="/studio" aria-label="Studio"><Sparkles size={18}/></Link></Button>
      <Button asChild variant="ghost" size="small" className="icon-button"><Link href="/notifications" aria-label="Notifications"><Bell size={18}/></Link></Button>
      </>}<ThemeButton/><Button size="small" variant="ghost" onClick={logout} disabled={busy}><LogOut size={15}/> Log out</Button></header>
      <main className="app-content" id="main"><Feedback notice={notice}/>{children}</main>
    </div>
  </div>
}

export function PageHeading({title,children}:{title:string;children?:React.ReactNode}) {
  return <div className="page-heading"><Bloom className="heading-bloom"/><h1>{title}</h1>{children&&<p>{children}</p>}</div>
}
