'use client'
import {useCallback,useRef,useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {Filter,Search,Sparkles,Undo2} from 'lucide-react'
import {api} from '@/lib/browser'
import {intentions} from '@/lib/options'
import type {BetaDiscovery,Member,Recommendation} from '@/lib/model'
import {Empty,ProfileCard} from './connections'
import {useAccountRefresh} from './account-refresh'
import {PageHeading} from './shell'
import {Feedback,useFeedback} from './feedback'
import {Button} from './ui/button'

const modes=[['for-you','For You'],['explore','Explore'],['search','Search'],['new','New Members'],['reconsider','Reconsider']] as const
type Mode=(typeof modes)[number][0]
type Filters={mode:Mode;term:string;intention?:typeof intentions[number]}
const empty:BetaDiscovery={cards:[],next:null,ranking:'hybrid-v2'}

export function BetaDiscover({initial,member,providerReady}:{initial:BetaDiscovery;member:Member;providerReady:boolean}) {
  const router=useRouter()
  const [filters,setFilters]=useState<Filters>({mode:'for-you',term:''})
  const [feed,setFeed]=useState(initial)
  const [lastPass,rememberPass]=useState<{id:string;name:string}>()
  const version=useRef(0)
  const {busy,notice,act}=useFeedback()
  const read=useCallback((f:Filters,cursor?:NonNullable<BetaDiscovery['next']>)=>api<BetaDiscovery>('beta-discovery',{
    p_mode:f.mode,p_search:f.term,p_intention:f.intention,p_before:cursor?.before,p_after:cursor?.after,
  }),[])
  const refresh=useCallback(async()=>{
    if (!member.discovery||filters.mode==='search') return
    const request=version.current
    const latest=await read(filters)
    if(version.current===request)setFeed(previous=>{
      if(previous.ranking!=='gemini-v2')return latest
      const lookup=new Map(latest.cards.map(card=>[card.id,card]))
      const reordered=previous.cards.map(card=>lookup.get(card.id))
      return latest.cards.length===reordered.length&&reordered.every((card):card is Recommendation=>Boolean(card))
        ?{...latest,ranking:'gemini-v2',cards:reordered}:latest
    })
  },[filters,member.discovery,read])
  useAccountRefresh(refresh,15000,member.discovery,member.city)

  function change(next:Filters) {
    const stamp=++version.current
    setFilters(next)
    setFeed(empty)
    if (next.mode==='search'&&next.term.length<3) return
    void act(async()=>{const updated=await read(next);if(stamp===version.current)setFeed(updated)})
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values=new FormData(event.currentTarget)
    change({mode:filters.mode,term:String(values.get('term')??'').trim(),intention:intentions.find(option=>option===values.get('intention'))})
  }
  function hide(id:string) {
    version.current++
    setFeed(previous=>({...previous,cards:previous.cards.filter(card=>card.id!==id)}))
  }
  function decide(id:string,decision:'interest'|'pass') {
    void act(async()=>{
      const selected=feed.cards.find(card=>card.id===id)
      const outcome=await api<{match_id:string|null}>('decide',{p_target:id,p_decision:decision})
      hide(id)
      if(decision==='pass'&&selected)rememberPass({id,name:selected.name})
      if(outcome.match_id)router.push('/journey/'+outcome.match_id)
      else await refresh()
    },decision==='pass'?'Pass saved. You can undo it.':'Interest sent.')
  }
  function reconsider(id:string) {
    void act(async()=>{
      version.current++
      await api('beta-undo-pass',{p_target:id})
      rememberPass(undefined)
      if(filters.mode==='search')setFeed(await read(filters))
      else await refresh()
    },'This profile is available to discover again.')
  }
  function loadMore() {
    if(!feed.next) return
    const cursor=feed.next
    const stamp=version.current
    void act(async()=>{
      const next=await read(filters,cursor)
      if(stamp===version.current)setFeed(previous=>({...next,cards:[...previous.cards,...next.cards.filter(card=>!previous.cards.some(item=>item.id===card.id))]}))
    })
  }
  function rerank(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void act(async()=>{
      const stamp=++version.current
      const ranked=await api<BetaDiscovery>('beta-rank',{consent:true})
      if(version.current===stamp)setFeed(ranked)
    })
  }
  if(!member.discovery)return <Empty title="Discovery is paused" href="/settings" label="Manage discovery">Your existing connections remain available.</Empty>
  return <section className="section-stack">
    <PageHeading title="Find your kind of connection.">See up to three curated picks each day or explore people who meet your mutual preferences.</PageHeading>
    <div className="discover-controls panel">
      <nav className="segmented" aria-label="Discovery views">{modes.map(([key,label])=><Button key={key} type="button" variant={filters.mode===key?'primary':'ghost'} size="small" aria-pressed={filters.mode===key} disabled={busy}
        onClick={()=>change({mode:key,term:'',intention:undefined})}>{label}</Button>)}</nav>
      <form key={filters.mode} className="discover-filter" onSubmit={submit}>
        {filters.mode==='search'&&<label>First name<input name="term" minLength={3} maxLength={40} defaultValue={filters.term} placeholder="At least 3 characters" required/></label>}
        <label>Relationship intention<select name="intention" defaultValue={filters.intention??''}><option value="">Any eligible intention</option>{intentions.map(item=><option key={item}>{item}</option>)}</select></label>
        <Button type="submit" variant="outline" size="small" disabled={busy}>{filters.mode==='search'?<Search size={16}/>:<Filter size={16}/>} {filters.mode==='search'?'Search profiles':'Apply filter'}</Button>
      </form>
    </div>
    {filters.mode==='for-you'&&<div className="row-actions">
      <Button size="small" variant="outline" disabled={busy} onClick={()=>void act(refresh)}>Refresh picks</Button><p className="inline-status"><Sparkles size={17}/>{feed.ranking==='gemini-v2'?'Gemini order applied':'Hybrid ranking · shared interests and recent choices'}</p>
      {providerReady&&feed.cards.length>1&&!filters.intention&&<details><summary className="text-link">Try Gemini ordering</summary>
        <form className="form-stack" onSubmit={rerank}><label className="check-label"><input type="checkbox" required/>Allow Gemini to compare anonymous compatibility scores for this request.</label><Button size="small" type="submit" disabled={busy}>Apply Gemini order</Button></form>
      </details>}
    </div>}
    {lastPass&&<div className="row-actions"><span>Passed on {lastPass.name}</span><Button size="small" variant="outline" type="button" disabled={busy} onClick={()=>reconsider(lastPass.id)}><Undo2 size={16}/>Undo pass</Button></div>}
    <Feedback notice={notice}/>
    {busy&&feed.cards.length===0?<div className="skeleton" role="status" aria-label="Loading profiles"/>:
      feed.cards.length?<div className="cards discover-cards">{feed.cards.map(card=><ProfileCard key={card.id} card={card} busy={busy} onDecision={decide} onRestore={filters.mode==='reconsider'?()=>reconsider(card.id):undefined} onBlocked={()=>hide(card.id)}/>)}</div>:
      <Empty title={filters.mode==='for-you'?'You’re caught up for today':filters.mode==='reconsider'?'No passes to reconsider':filters.mode==='search'?'No matching profiles':'No eligible profiles yet'}>
        {filters.mode==='search'?'Search by first name. Results respect each person’s visibility and preferences.':'Try another view or check back when more profiles become eligible.'}
      </Empty>}
    {feed.next&&<Button className="justify-self-center" size="small" variant="outline" disabled={busy} type="button" onClick={loadMore}>Load more profiles</Button>}
  </section>
}
