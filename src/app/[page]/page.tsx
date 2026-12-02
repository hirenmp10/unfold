import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound,redirect } from 'next/navigation'
import { AuthForm,DemoAccess,type AuthMode } from '@/components/auth'
import { PublicFooter,PublicHeader } from '@/components/brand'
import { ConnectionsView,Dashboard,Discovery,Empty } from '@/components/connections'
import { MessageList } from '@/components/journey'
import { Legal } from '@/components/legal'
import { ProfileEditor } from '@/components/profile'
import { Moderation,Premium,Settings } from '@/components/settings'
import { BetaAdmin,type BetaAdminData } from '@/components/beta-admin'
import { BetaNotifications,BetaStudio } from '@/components/beta-tools'
import { BetaBio,BetaGallery } from '@/components/beta-profile'
import { betaEnabled } from '@/lib/beta'
import { geminiConfigured } from '@/services/beta-ai'
import { betaRecovery } from '@/services/beta-config'
import { AppShell } from '@/components/shell'
import { Button } from '@/components/ui/button'
import type { AdminData,Connections,Person,Recommendation } from '@/lib/model'
import { configured,session } from '@/lib/supabase-server'
import { hasRecentRecovery } from '@/lib/recovery'
import { demoEnabled,evaluatorOnly } from '@/lib/evaluator'
import { protectedPage,query } from '@/services/pages'

const authPages=['login','register','forgot-password','reset-password']
const legalPages=['privacy','terms','support']
const accountPages=['home','discover','connections','messages','onboarding','profile','settings','premium','admin']
type Props={params:Promise<{page:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}

export async function generateMetadata({params}:Props):Promise<Metadata> {
  const {page}=await params
  return {title:page.split('-').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ')}
}

export default async function Page({params,searchParams}:Props) {
  const {page}=await params
  const search=await searchParams
  if (page==='register'&&evaluatorOnly) redirect('/demo')
  if (authPages.includes(page)) {
    const ready=configured()
    if (page==='reset-password'&&ready) {
      const {data}=await (await session()).auth.getClaims()
      if (!hasRecentRecovery(data?.claims.amr)) redirect('/forgot-password')
    }
    return <><PublicHeader/><main className="auth-main" id="main"><AuthForm mode={page as AuthMode} ready={ready} demo={demoEnabled} expired={search.link==='expired'} resetDone={page==='login'&&search.reset==='success'} recovery={!betaEnabled||betaRecovery()}/></main><PublicFooter/></>
  }
  if (legalPages.includes(page)) return <><PublicHeader/><main id="main"><Legal kind={page as 'privacy'|'terms'|'support'}/></main><PublicFooter/></>
  if (page==='demo'&&demoEnabled) return <><PublicHeader/><main id="main"><DemoAccess ready={configured()}/></main><PublicFooter/></>
  if (!accountPages.includes(page)&&!(betaEnabled&&['studio','notifications'].includes(page))) notFound()

  const auth=await protectedPage(page)
  if (!auth) return <><PublicHeader/><main className="content-wrap" id="main"><Empty title="Account access is unavailable">Visit Support if you believe this is an error.</Empty><Button asChild variant="outline" className="mt-3"><Link href="/support">Support</Link></Button></main><PublicFooter/></>
  const {db,member}=auth
  let content:React.ReactNode
  switch(page) {
    case 'studio': {
      const [recs,plus]=await Promise.all([query<Recommendation[]>(db,'u_discover'),query<boolean>(db,'u_beta_plus')])
      content=<BetaStudio suggested={recs.map(({id,name})=>({id,name}))} plus={plus} providerReady={geminiConfigured()}/>
      break
    }
    case 'notifications': content=<BetaNotifications initial={await query(db,'u_beta_notices')} enabled={member.notifications}/>;break
    case 'home': {
      const [recs,connections]=await Promise.all([query<Recommendation[]>(db,'u_discover'),query<Connections>(db,'u_connections')])
      content=<Dashboard member={member} recommendations={recs} connections={connections}/>
      break
    }
    case 'discover': content=<Discovery initial={await query<Recommendation[]>(db,'u_discover')} member={member}/>;break
    case 'connections': content=<ConnectionsView initial={await query<Connections>(db,'u_connections')}/>;break
    case 'messages': {
      const {matches}=await query<Connections>(db,'u_connections')
      content=<MessageList connections={matches} me={member.id} selected={typeof search.match==='string'?search.match:undefined}/>
      break
    }
    case 'onboarding': case 'profile':
      content=<div className="section-stack"><ProfileEditor member={member} editing={page==='profile'}/>{betaEnabled&&page==='profile'&&<><BetaBio initial={await query<string>(db,'u_beta_bio')}/><BetaGallery initial={await query<string[]>(db,'u_beta_gallery_list')}/></>}</div>;break
    case 'settings': content=<Settings initial={member} initialBlocks={member.deleting||member.suspended?[]:await query<Person[]>(db,'u_blocks')}/>;break
    case 'premium':
      content=betaEnabled?<section className="section-stack form-width"><h1>UNFOLD Plus.</h1><div className="panel">
        <h2>{await query<boolean>(db,'u_beta_plus')?'Complimentary beta access':'Standard beta access'}</h2>
        <p>Plus includes optional provider-backed writing assistance where enabled. Matching, chat and safety controls are free. This beta has no billing.</p></div></section>:<Premium initial={member}/>;break
    case 'admin': content=<div className="section-stack"><Moderation initial={await query<AdminData>(db,'u_admin')}/>{betaEnabled&&<BetaAdmin initial={await query<BetaAdminData>(db,'u_beta_admin')}/>}</div>;break
  }
  return <AppShell member={member} page={`/${page}`}>{content}</AppShell>
}
