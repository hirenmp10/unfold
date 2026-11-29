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
    return <><PublicHeader/><main className="auth-main" id="main"><AuthForm mode={page as AuthMode} ready={ready} demo={demoEnabled} expired={search.link==='expired'} resetDone={page==='login'&&search.reset==='success'}/></main><PublicFooter/></>
  }
  if (legalPages.includes(page)) return <><PublicHeader/><main id="main"><Legal kind={page as 'privacy'|'terms'|'support'}/></main><PublicFooter/></>
  if (page==='demo'&&demoEnabled) return <><PublicHeader/><main id="main"><DemoAccess ready={configured()}/></main><PublicFooter/></>
  if (!accountPages.includes(page)) notFound()

  const auth=await protectedPage(page)
  if (!auth) return <><PublicHeader/><main className="content-wrap" id="main"><Empty title="Account access is unavailable">Visit Support if you believe this is an error.</Empty><Button asChild variant="outline" className="mt-3"><Link href="/support">Support</Link></Button></main><PublicFooter/></>
  const {db,member}=auth
  let content:React.ReactNode
  switch(page) {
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
    case 'onboarding': case 'profile': content=<ProfileEditor member={member} editing={page==='profile'}/>;break
    case 'settings': content=<Settings initial={member} initialBlocks={member.deleting||member.suspended?[]:await query<Person[]>(db,'u_blocks')}/>;break
    case 'premium': content=<Premium initial={member}/>;break
    case 'admin': content=<Moderation initial={await query<AdminData>(db,'u_admin')}/>;break
  }
  return <AppShell member={member} page={`/${page}`}>{content}</AppShell>
}
