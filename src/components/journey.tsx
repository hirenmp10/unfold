'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback,useEffect,useRef,useState,type FormEvent } from 'react'
import { LockKeyhole, MessageCircle, RefreshCw } from 'lucide-react'
import { motion,useReducedMotion } from 'motion/react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { api,ApiError,realtimeClient } from '@/lib/browser'
import type { Connection,Journey,Message } from '@/lib/model'
import { icebreaker } from '@/lib/options'
import { Avatar,Empty,SafetyActions } from './connections'
import { Feedback,useFeedback } from './feedback'
import { Photo } from './profile'
import { PageHeading } from './shell'
import { Button } from './ui/button'

function AnswerPair({mine,theirs,name}:{mine:string;theirs:string;name:string}) {
  const reduced=useReducedMotion()
  return <motion.div className="journey-answers" initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={{duration:.22}}><div><strong>You</strong><p>{mine}</p></div><div><strong>{name}</strong><p>{theirs}</p></div></motion.div>
}

export function JourneyView({initial}:{initial:Journey}) {
  const router=useRouter()
  const [journey,setJourney]=useState(initial)
  const [closed,setClosed]=useState(false)
  const {busy,notice,act}=useFeedback()
  const refresh=useCallback(async()=>{
    try { setJourney(await api<Journey>('journey',{p_match:initial.id})) }
    catch(error) {
      if (error instanceof ApiError && (error.status===403||error.status===401)) setClosed(true)
      else throw error
    }
  },[initial.id])
  useEffect(()=>{
    const interval=window.setInterval(()=>{if (!document.hidden) void refresh().catch(()=>{})},5000)
    return ()=>window.clearInterval(interval)
  },[refresh])

  function progress(step:'icebreaker'|'scenario'|'skip'|'photo'|'end',value='',success?:string) {
    void act(async()=>{
      const data=await api<Journey>('progress',{p_match:journey.id,p_step:step,p_value:value})
      if (step==='end') router.replace('/connections')
      else setJourney(data)
    },success)
  }

  if (closed) return <Empty title="This connection is unavailable" href="/connections" label="Back to connections"/>
  const name=journey.other.name
  const iceDone=Boolean(journey.my_icebreaker&&journey.their_icebreaker)
  const scenarioDone=Boolean(journey.my_answer&&journey.their_answer)
  return <div className="section-stack form-width">
    <PageHeading title={`Get to know ${name}.`}>You both expressed interest. Take the guided route or agree to open a regular conversation.</PageHeading>
    <ol className="journey-progress" aria-label="Journey progress">{[['Connected',true],['Icebreaker',iceDone],['Scenario',scenarioDone],['Chat',journey.chat]].map(([step,done])=><li key={String(step)} data-done={done}>{step}</li>)}</ol>
    <div className="row-actions"><Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>void act(refresh)}><RefreshCw size={15}/> Refresh journey</Button><Link href="/connections" className="text-link">All connections</Link></div>
    <Feedback notice={notice}/>
    <section className="panel"><h2>Icebreaker</h2><p>{icebreaker}</p>
      {iceDone?<AnswerPair mine={journey.my_icebreaker!} theirs={journey.their_icebreaker!} name={name}/>:journey.my_icebreaker?<p className="inline-status">Answer saved. Both responses appear after {name} answers.</p>:
        <form className="form-stack" onSubmit={event=>{event.preventDefault();progress('icebreaker',String(new FormData(event.currentTarget).get('answer')),'Icebreaker answer saved.')}}>
          <label>Your icebreaker answer<textarea name="answer" required minLength={2} maxLength={400}/></label><Button type="submit" disabled={busy}>Submit icebreaker</Button>
        </form>}
    </section>
    <section className="panel"><h2>Shared scenario</h2>{!iceDone?<p>Both people need to answer the icebreaker first.</p>:<>
      <p>{journey.question}</p>
      {scenarioDone?<><AnswerPair mine={journey.my_answer!} theirs={journey.their_answer!} name={name}/><p className="mt-3">{journey.my_answer===journey.their_answer?'You chose the same option. Ask each other what made it feel right.':'You chose different options. Ask each other what you like about your choice.'}</p></>:
        journey.my_answer?<p className="inline-status">Answer saved. {name}’s response will appear once they submit.</p>:
        <form className="form-stack" onSubmit={event=>{event.preventDefault();progress('scenario',String(new FormData(event.currentTarget).get('scenario')),'Scenario answer saved.')}}>
          <fieldset><legend>What would you choose?</legend><div className="option-grid">{journey.options.map(option=><label key={option}><input type="radio" name="scenario" required value={option}/>{option}</label>)}</div></fieldset>
          <Button type="submit" disabled={busy}>Submit scenario</Button>
        </form>}</>}
    </section>
    <section className="panel"><h2>Photo sharing</h2><p><LockKeyhole size={16} className="inline"/> Both people decide separately. You can chat with photos hidden.</p>
      {scenarioDone&&<div className="form-stack">
        {!journey.photo_enabled?<p>Photo participation is disabled. <Link className="text-link" href="/settings">Manage privacy settings</Link>.</p>:
          !journey.has_photo?<p><Link className="text-link" href="/profile">Upload a photo</Link> if you’d like the option to share it.</p>:
          <div className="row-actions">{journey.my_photo!==true&&<Button type="button" size="small" disabled={busy} onClick={()=>progress('photo','yes','Your choice was saved.')}>Agree to reveal</Button>}
            {journey.my_photo!==false&&<Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>progress('photo','no','Your photo will stay private.')}>{journey.my_photo?'Withdraw photo permission':'Keep photos private'}</Button>}
          </div>}
        {journey.my_photo===true&&!journey.photos&&<p>Your permission is saved. Photos stay hidden until both people agree.</p>}
        {journey.my_photo===false&&<p>You chose to keep photos private.</p>}
      </div>}
      {!scenarioDone&&<p>Photo sharing becomes available after both people answer the shared scenario.</p>}
      {journey.photos&&<div className="journey-photos"><Photo person={journey.me} match={journey.id} alt="Your shared photo"/><Photo person={journey.other.id} match={journey.id} alt={`${name}’s shared photo`}/></div>}
    </section>
    {journey.chat?<Chat match={journey.id} me={journey.me} other={journey.other.id} name={name}/>:<section className="panel"><h2>Continue to chat</h2><p>After the shared scenario, chat is available automatically. You can also both choose to skip the activities and open chat now.</p>
      <div className="row-actions mt-3"><Button type="button" variant="outline" size="small" disabled={busy||journey.skipped} onClick={()=>progress('skip','', 'Your preference to open chat is saved.')}><MessageCircle size={15}/>{journey.skipped?'Waiting for their choice':'Choose to open chat'}</Button></div>
    </section>}
    <SafetyActions target={journey.other.id} onBlocked={()=>router.replace('/connections')} onEnd={()=>progress('end')}/>
  </div>
}

export function Chat({match,me,other,name}:{match:string;me:string;other:string;name:string}) {
  const [messages,setMessages]=useState<Message[]>([])
  const [older,setOlder]=useState(true)
  const [initial,setInitial]=useState(true)
  const [unavailable,setUnavailable]=useState(false)
  const [reported,setReported]=useState<number>()
  const [draft,setDraft]=useState('')
  const {act,busy,notice,setNotice}=useFeedback()
  const bottom=useRef<HTMLDivElement>(null)

  const refresh=useCallback(async()=>{
    try {
      const latest=await api<Message[]>('messages',{p_match:match})
      setMessages(existing=>{
        const ordered=new Map(existing.map(message=>[message.id,message]))
        latest.forEach(message=>ordered.set(message.id,message))
        return Array.from(ordered.values()).sort((a,b)=>a.id-b.id)
      })
      if (latest.length<40) setOlder(false)
      setInitial(false)
    } catch(error) {
      if (error instanceof ApiError&&(error.status===403||error.status===401)) {
        setMessages([])
        setUnavailable(true)
      } else throw error
    }
  },[match])

  useEffect(()=>{
    const update=()=>void refresh().catch(()=>setNotice({text:'Messages could not refresh. Retrying shortly.',error:true}))
    update()
    const db=realtimeClient()
    let subscription:RealtimeChannel|undefined
    let disposed=false
    if (db) {
      void (async()=>{
        // The subscriber needs an authenticated token before it joins the RLS-filtered publication.
        const {data:{session}}=await db.auth.getSession()
        if (disposed||!session) return
        await db.realtime.setAuth(session.access_token)
        if (disposed) return
        subscription=db.channel(`connection-${match}`)
          .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:`match_id=eq.${match}`},update)
          .subscribe()
      })().catch(()=>{})
    }
    const timer=window.setInterval(()=>{if (!document.hidden) update()},6000)
    return ()=>{
      disposed=true
      window.clearInterval(timer)
      if(db&&subscription) void db.removeChannel(subscription)
    }
  },[match,refresh,setNotice])

  const latest=messages.at(-1)?.id
  useEffect(()=>{
    if (!latest) return
    bottom.current?.scrollIntoView({block:'nearest'})
    void api('read',{p_match:match,p_through:latest}).catch(()=>{})
  },[latest,match])

  function olderMessages() {
    const first=messages[0]
    if (!first) return
    void act(async()=>{
      const previous=await api<Message[]>('messages',{p_match:match,p_before:first.id})
      setMessages(list=>[...previous,...list])
      setOlder(previous.length===40)
    })
  }
  function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void act(async()=>{
      await api('send',{p_match:match,p_body:draft})
      setDraft('')
      await refresh()
    })
  }

  return <section className="panel" aria-label={`Chat with ${name}`}><h2>Conversation with {name}</h2>
    {unavailable?<p>Conversation unavailable.</p>:<>
      {older&&messages.length>0&&<Button type="button" size="small" variant="ghost" disabled={busy} onClick={olderMessages}>Load older messages</Button>}
      <div className="chat-scroll" role="log" aria-label="Message history" aria-busy={initial}>
        {initial?<div className="skeleton"/>:messages.length===0?<p>Start with a message about something you have in common.</p>:messages.map(message=><div className={message.sender===me?'message mine':'message'} key={message.id}><p>{message.body}</p><small><time dateTime={message.created_at}>{new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date(message.created_at))}</time>{message.sender===other&&<button type="button" onClick={()=>setReported(message.id)}>Report message</button>}</small></div>)}
        <div ref={bottom}/>
      </div>
      {reported&&<div><SafetyActions key={reported} message={reported} target={other}/><Button size="small" type="button" variant="ghost" onClick={()=>setReported(undefined)}>Close message report</Button></div>}
      <form className="form-stack" onSubmit={send}><label>Message<textarea value={draft} onChange={event=>setDraft(event.target.value)} maxLength={1500} required/></label><Button type="submit" disabled={busy||!draft.trim()}>Send message</Button></form>
    </>}
    <Feedback notice={notice}/>
  </section>
}

export function MessageList({connections,me,selected}:{connections:Connection[];me:string;selected?:string}) {
  const chats=connections.filter(match=>match.chat&&!match.ended)
  const active=chats.find(match=>match.id===selected) ?? chats[0]
  const router=useRouter()
  const {act,notice}=useFeedback()
  function end(match:string) {
    void act(async()=>{await api('progress',{p_match:match,p_step:'end'});router.replace('/connections')})
  }
  return <div className="section-stack"><PageHeading title="Your messages.">Conversations open after the shared scenario or when you both choose to skip to chat.</PageHeading><Feedback notice={notice}/>
    {active?<><nav className="pills" aria-label="Conversations">{chats.map(match=><Button asChild size="small" key={match.id} variant={match.id===active.id?'primary':'outline'}><Link href={`/messages?match=${match.id}`} aria-current={match.id===active.id?'page':undefined}>{match.name}{match.unread>0?` · ${match.unread} unread`:''}</Link></Button>)}</nav>
    <div className="identity"><Avatar name={active.name}/><Link className="text-link" href={`/journey/${active.id}`}>View journey with {active.name}</Link></div>
    <Chat key={active.id} match={active.id} me={me} other={active.other_id} name={active.name}/><SafetyActions key={`safety-${active.id}`} target={active.other_id} onBlocked={()=>router.replace('/connections')} onEnd={()=>end(active.id)}/></>:
    <Empty title="No open conversations" href="/connections" label="See your connections"/>}
  </div>
}
