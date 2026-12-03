import {notFound} from 'next/navigation'
import {BetaNotifications} from '@/components/beta-tools'
import {Empty} from '@/components/connections'
import {PublicFooter,PublicHeader} from '@/components/brand'
import {NotificationPreferences} from '@/components/notification-preferences'
import {QuietHoursForm} from '@/components/quiet-hours-form'
import {AppShell} from '@/components/shell'
import {Button} from '@/components/ui/button'
import {betaEnabled} from '@/lib/beta'
import type {PushPreferences} from '@/lib/beta-push'
import {protectedPage,query} from '@/services/pages'
import {vapidConfig} from '@/services/push-delivery'
import Link from 'next/link'

export const metadata={title:'Notifications'}

export default async function Notifications({searchParams}:{searchParams:Promise<{preferences?:string|string[]}>}) {
  if(!betaEnabled)notFound()
  const auth=await protectedPage('notifications')
  if(!auth)return <><PublicHeader/><main className="content-wrap" id="main"><Empty title="Account access is unavailable">Visit Support if you believe this is an error.</Empty><Button asChild variant="outline" className="mt-3"><Link href="/support">Support</Link></Button></main><PublicFooter/></>
  const {db,member}=auth
  const [notices,preferences,search]=await Promise.all([
    query<Parameters<typeof BetaNotifications>[0]['initial']>(db,'u_beta_notices'),
    query<PushPreferences>(db,'u_beta_push_preferences'),
    searchParams,
  ])
  return <AppShell member={member} page="notifications">
    <div className="section-stack form-width">
      <BetaNotifications initial={notices} enabled={member.notifications}/>
      <NotificationPreferences publicKey={vapidConfig()?.publicKey??null}/>
      <section className="panel"><QuietHoursForm initial={preferences} status={search.preferences}/></section>
    </div>
  </AppShell>
}
