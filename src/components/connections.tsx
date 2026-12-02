'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback,useRef,useState,type CSSProperties,type FormEvent } from 'react'
import { useAccountRefresh } from './account-refresh'
import { ChevronDown, Compass, Heart, HeartHandshake, LockKeyhole, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/browser'
import { factorOrder,reasons } from '@/lib/options'
import type { BetaDiscovery,Card,Connections,Member,Recommendation } from '@/lib/model'
import { Button } from './ui/button'
import { Feedback,useFeedback } from './feedback'
import { PageHeading } from './shell'

export function Avatar({name,slot}:{name:string;slot?:number}) {
  return <span className="avatar" data-slot={slot} aria-hidden="true">{name.slice(0,1).toUpperCase()}</span>
}

export function Empty({title,children,href,label}:{title:string;children?:React.ReactNode;href?:string;label?:string}) {
  return <div className="empty"><span className="feature-icon" aria-hidden="true"><Compass size={20}/></span><h3>{title}</h3>{children&&<p>{children}</p>}{href&&<Button asChild size="small" variant="outline"><Link href={href}>{label}</Link></Button>}</div>
}

export function SafetyActions({target,message,onBlocked,onEnd}:{target:string;message?:number;onBlocked?:()=>void;onEnd?:()=>void}) {
  const {busy,notice,act}=useFeedback()
  const [report,setReport]=useState(Boolean(message))
  const [confirm,setConfirm]=useState<'block'|'end'|null>(null)
  const main=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    await act(async()=>{
      await api('report',{p_target:target,p_reason:input.get('reason'),p_notes:input.get('notes'),p_message:message})
      setReport(false)
    },'Report sent to the moderation queue.')
  }
  function block() {
    void act(async()=>{await api('block',{p_target:target,p_enabled:true});setConfirm(null);onBlocked?.()},'Profile blocked.')
  }
  return <details className="safety-actions" open={message?true:undefined}>
    <summary className="details-trigger"><ShieldCheck size={15}/>{message?'Report this message':'Safety options'}<ChevronDown size={16}/></summary>
    <div className="row-actions">
      {!message&&<><Button size="small" type="button" variant="ghost" onClick={()=>setReport(!report)}>{report?'Close report':'Report'}</Button><Button type="button" size="small" variant="ghost" onClick={()=>setConfirm('block')}>Block</Button>
      {onEnd&&<Button type="button" size="small" variant="ghost" onClick={()=>setConfirm('end')}>End connection</Button>}</>}
    </div>
    {confirm&&<div className="form-stack"><p>{confirm==='block'?'This person will disappear from Discovery and will lose access to this conversation.':'Both people will lose access to this conversation.'}</p><div className="row-actions"><Button size="small" type="button" variant="danger" disabled={busy} onClick={confirm==='block'?block:onEnd}>{confirm==='block'?'Confirm block':'Confirm end'}</Button><Button type="button" size="small" variant="outline" onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
    {report&&<form className="form-stack" onSubmit={main}>
      <label>Concern<select name="reason">{reasons.map(option=><option key={option}>{option}</option>)}</select></label>
      <label>Details (optional)<textarea name="notes" maxLength={500}/></label>
      <Button type="submit" size="small" disabled={busy}>Send report</Button>
    </form>}
    <Feedback notice={notice}/>
  </details>
}

export function ProfileCard({card,onDecision,onBlocked,onRestore,busy=false}:{card:Card|Recommendation;onDecision:(id:string,decision:'interest'|'pass')=>void;onBlocked:()=>void;onRestore?:()=>void;busy?:boolean}) {
  const quality='compatibility' in card ? card.compatibility : null
  const shared=quality?.shared_values ?? []
  const why=['related_interests' in card&&card.related_interests?'Your interests share themes, even where the activities differ.':null,shared.length?`You both value ${shared.join(', ')}.`:null,quality?.shared_intention?`You share the same relationship intention.`:null,quality?.shared_interests.length?`You share ${quality.shared_interests.join(', ')}.`:null,quality?.shared_availability.length?`You both tend to be free ${quality.shared_availability.join(', ')}.`:null].filter(Boolean)
  return <article className="panel profile-card" aria-label={card.name}>
    <div className="card-top"><Avatar name={card.name} slot={'slot' in card?card.slot:undefined}/><div><h2>{card.name}, {card.age}</h2><small>{card.city}{card.pronouns&&` · ${card.pronouns}`}</small></div>{quality&&<span className="score" title="Recommendation score" style={{'--score':`${quality.score}%`} as CSSProperties}><span>{quality.score}%</span></span>}</div>
    <p className="inline-status"><Heart size={14}/>{card.intention}</p>
    <div className="pills">{card.interests.map(interest=><span className="pill" key={interest}>{interest}</span>)}</div>
    <div className="prompt-box"><small>{card.prompt_kind}</small><p>{card.prompt}</p></div>
    {quality&&<details className="compatibility"><summary className="details-trigger">Why you might connect<ChevronDown size={16}/></summary>
      <p>{why.join(' ')||'This profile meets your mutual discovery preferences.'}</p>
      <div className="factors">{factorOrder.map(factor=><div className="factor-row" key={factor}><span>{factor}</span><progress aria-label={factor} value={quality.factors[factor]} max={100}/><span>{quality.factors[factor]}%</span></div>)}</div>
      {quality.shared_communication&&<p>Both prefer {quality.shared_communication.toLowerCase()}.</p>}
      <small>This score describes shared preferences and can’t predict romantic success.</small>
    </details>}
    <p className="inline-status"><LockKeyhole size={14}/> Photo private</p>
    <div className="row-actions">{onRestore?<Button variant="outline" size="small" disabled={busy} onClick={onRestore}>Reconsider profile</Button>:<>
      <Button variant="outline" size="small" disabled={busy} onClick={()=>onDecision(card.id,'pass')}>Pass</Button>
      <Button size="small" disabled={busy} onClick={()=>onDecision(card.id,'interest')}><Heart size={15}/> Interested</Button></>}</div>
    <SafetyActions target={card.id} onBlocked={onBlocked}/>
  </article>
}

export function Discovery({initial,member,compact=false,hybrid=false}:{initial:Recommendation[];member:Member;compact?:boolean;hybrid?:boolean}) {
  const router=useRouter()
  const [cards,setCards]=useState(initial)
  const {busy,notice,act}=useFeedback()
  const revision=useRef(0)
  const refresh=useCallback(async()=>{
    if(!member.discovery) return
    const started=revision.current
    const latest=hybrid?(await api<BetaDiscovery>('beta-discovery')).cards:await api<Recommendation[]>('discover')
    if (started===revision.current) setCards(latest)
  },[member.discovery,hybrid])
  useAccountRefresh(refresh,hybrid?15000:22000,member.discovery,hybrid?member.city:undefined)
  function hide(id:string) {
    revision.current++
    setCards(old=>old.filter(card=>card.id!==id))
  }
  function decide(id:string,decision:'interest'|'pass') {
    void act(async()=>{
      const result=await api<{match_id:string|null}>('decide',{p_target:id,p_decision:decision})
      hide(id)
      if (result.match_id) router.push(`/journey/${result.match_id}`)
    },decision==='interest'?'Interest sent. You’ll connect if it’s mutual.':'Passed on this recommendation.')
  }
  return <section className="section-stack">
    {compact?<div className="section-title"><h2 className="subheading">Today’s recommendations</h2><Link href="/discover" className="text-link">Discover</Link></div>:<PageHeading title="A few people to meet.">Up to three recommendations each day. Your next set is available on a new Bengaluru calendar day.</PageHeading>}
    <Feedback notice={notice}/>
    {!member.discovery?<Empty title="Discovery is paused" href="/settings" label="Manage discovery">Your existing connections are still available.</Empty>:
      cards.length?<div className="cards">{cards.map(card=><ProfileCard key={card.id} card={card} onDecision={decide} onBlocked={()=>hide(card.id)} busy={busy}/>)}</div>:
        <Empty title="You’re caught up for today" href="/connections" label="See connections">When eligible profiles are available on a new day, they’ll appear here.</Empty>}
  </section>
}

export function ConnectionsView({initial}:{initial:Connections}) {
  const router=useRouter()
  const [data,setData]=useState(initial)
  const {busy,notice,act}=useFeedback()
  const refresh=useCallback(()=>api<Connections>('connections').then(setData),[])
  useAccountRefresh(refresh)
  function decide(id:string,decision:'interest'|'pass') {
    void act(async()=>{
      const result=await api<{match_id:string|null}>('decide',{p_target:id,p_decision:decision})
      if (result.match_id) router.push(`/journey/${result.match_id}`)
      await refresh()
    },decision==='pass'?'Passed on this interest.':undefined)
  }
  return <div className="section-stack">
    <PageHeading title="Your connections.">Pick up a journey, respond to interest, or see what you’ve sent.</PageHeading>
    <Feedback notice={notice}/>
    <section className="panel"><h2>Mutual connections</h2>{data.matches.some(match=>!match.ended)?data.matches.filter(match=>!match.ended).map(match=><div className="list-row" key={match.id}><div className="identity"><Avatar name={match.name}/><div><strong>{match.name}</strong><p>{match.stage}{match.unread>0&&` · ${match.unread} unread`}</p></div></div><Button asChild size="small" variant="outline"><Link href={`/journey/${match.id}`}>Open journey</Link></Button></div>):<p>When interest is mutual, the journey appears here.</p>}</section>
    <section><div className="section-title"><h2 className="subheading">Incoming interest</h2><Button variant="outline" size="small" disabled={busy} onClick={()=>void act(refresh)}>Refresh</Button></div>
      {data.incoming.length?<div className="cards">{data.incoming.map(card=><ProfileCard key={card.id} card={card} busy={busy} onDecision={decide} onBlocked={()=>void act(refresh)}/>)}</div>:<Empty title="No pending interest"/>}</section>
    <div className="two-col"><section className="panel"><h2>Interest you’ve sent</h2>{data.outgoing.length?data.outgoing.map(person=><div className="list-row" key={person.id}><strong>{person.name}</strong><small>Pending</small></div>):<p>No pending outgoing interest.</p>}</section>
    <section className="panel"><h2>Connection history</h2>{data.matches.some(match=>match.ended)?data.matches.filter(match=>match.ended).map(match=><div className="list-row" key={match.id}><span>{match.name}</span><small>Ended</small></div>):<p>No ended connections.</p>}</section></div>
  </div>
}

export function Dashboard({member,recommendations,connections,hybrid=false}:{member:Member;recommendations:Recommendation[];connections:Connections;hybrid?:boolean}) {
  const [current,setCurrent]=useState(member)
  const [batch,setBatch]=useState(recommendations)
  const [batchRevision,reviseBatch]=useState(0)
  const {busy,notice,act}=useFeedback()
  const [liveConnections,setConnections]=useState(connections)
  const refresh=useCallback(()=>api<Connections>('connections').then(setConnections),[])
  useAccountRefresh(refresh)
  const engaged=liveConnections.matches.filter(match=>!match.ended)
  const unread=engaged.reduce((total,match)=>total+match.unread,0)
  function toggleDiscovery() {
    void act(async()=>{
      const changed=await api<Member>('settings',{p_discovery:!current.discovery})
      setCurrent(changed)
      if (changed.discovery) {
        setBatch(hybrid?(await api<BetaDiscovery>('beta-discovery')).cards:await api<Recommendation[]>('discover'))
        reviseBatch(previous=>previous+1)
      }
    },'Discovery preference saved.')
  }
  return <div className="section-stack">
    <PageHeading title={`Hello, ${member.name}.`}>Take a look at today’s introductions or continue a conversation you’ve already started.</PageHeading>
    <Discovery key={batchRevision} initial={batch} member={current} compact hybrid={hybrid}/>
    <section className="panel"><div className="section-title"><h2>Active connections</h2><Link href="/connections" className="text-link">View all</Link></div>
      {engaged.length?engaged.slice(0,4).map(match=><div key={match.id} className="list-row"><div className="identity"><Avatar name={match.name}/><div><strong>{match.name}</strong><p>{match.stage}</p></div></div><Button variant="outline" size="small" asChild><Link href={`/journey/${match.id}`}>Continue</Link></Button></div>):<p><HeartHandshake className="inline" size={17}/> A connection begins when you both express interest.</p>}
      <div className="pills">{liveConnections.incoming.length>0&&<Link className="pill" href="/connections">{liveConnections.incoming.length} incoming</Link>}{unread>0&&<Link className="pill" href="/messages">{unread} unread</Link>}</div>
    </section>
    <div className="two-col"><section className="panel"><Compass size={21}/><h3>{current.discovery?'Discovery is on':'Discovery is paused'}</h3><p>Pause new introductions whenever you want to focus on the connections you have.</p>
      <Button type="button" size="small" variant="outline" className="mt-3 mb-2" disabled={busy} onClick={toggleDiscovery}>{current.discovery?'Pause discovery':'Resume discovery'}</Button><Feedback notice={notice}/></section>
    <section className="panel"><ShieldCheck size={21}/><h3>Profile complete</h3><p>{member.has_photo?'Your photo is stored privately.':'You can add a photo whenever you’re ready.'}</p><Link href="/profile" className="text-link">Edit profile</Link> · <Link href="/settings#safety" className="text-link">Safety settings</Link></section></div>
  </div>
}
