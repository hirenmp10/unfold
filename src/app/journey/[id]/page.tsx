import { notFound,redirect } from 'next/navigation'
import { z } from 'zod'
import { Empty } from '@/components/connections'
import { JourneyView } from '@/components/journey'
import { AppShell } from '@/components/shell'
import type { Journey } from '@/lib/model'
import { protectedPage } from '@/services/pages'

export const metadata={title:'Connection journey'}
export default async function JourneyPage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params
  if (!z.uuid().safeParse(id).success) notFound()
  const state=await protectedPage('journey')
  if (!state) redirect('/home')
  const {data,error}=await state.db.rpc('u_journey',{p_match:id})
  return <AppShell member={state.member} page="/connections">{error?<Empty title="This connection is unavailable" href="/connections" label="Back to connections"/>:<JourneyView key={id} initial={data as Journey}/>}</AppShell>
}
