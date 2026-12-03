'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback,useEffect,useRef,useState,type FormEvent } from 'react'
import { Check, Heart, LockKeyhole, MessageCircle, RefreshCw, Sparkles } from 'lucide-react'
import { motion,useReducedMotion } from 'motion/react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import {BetaActivities} from './beta-activities'
import { betaEnabled } from '@/lib/beta'
import { api,ApiError,authenticateRealtime,realtimeClient } from '@/lib/browser'
import type { Connection,Connections,Journey,Message } from '@/lib/model'
import { useAccountRefresh } from './account-refresh'
import { icebreaker } from '@/lib/options'
import { Avatar,Empty,SafetyActions } from './connections'
import { Feedback,useFeedback } from './feedback'
import { Photo } from './profile'
import { PageHeading } from './shell'
import { Button } from './ui/button'
import { Bloom } from './bloom'

const isUnavailable=(error:unknown)=>error instanceof ApiError && (error.status===403||error.status===401)

function AnswerPair({mine,theirs,name}:{mine:string;theirs:string;name:string}) {
  const reduced=useReducedMotion()
  return <motion.div className="journey-answers" initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={{duration:.22}}><div><strong>You</strong><p>{mine}</p></div><div><strong>{name}</strong><p>{theirs}</p></div></motion.div>
}

export function JourneyView({initial,shared=[],providerReady=false}:{initial:Journey;shared?:string[];providerReady?:boolean}) {
  const router=useRouter()
  const [journey,setJourney]=useState(initial)
  const [closed,setClosed]=useState(false)
  const [previewedVersion,setPreviewedVersion]=useState<string>()
  const [refreshFailed,setRefreshFailed]=useState(false)
  const mutation=useRef(false)
  const requestId=useRef(0)
  const invalidateRefresh=useCallback(()=>{requestId.current++},[])
  const {busy,notice,act}=useFeedback()
  const refresh=useCallback(async()=>{
    if (mutation.current) return
    const id=++requestId.current
    try {
      const current=await api<Journey>('journey',{p_match:initial.id})
      if (id!==requestId.current) return
      setRefreshFailed(false)
      setJourney(current)
    } catch(error) {
      if (id!==requestId.current) return
      if (isUnavailable(error)) { setClosed(true);return }
      setRefreshFailed(true)
      throw error
    }
  },[initial.id])
  useAccountRefresh(refresh,8000)
  useEffect(()=>{
    if (betaEnabled) return invalidateRefresh
    const update=()=>{if (!document.hidden) void refresh().catch(()=>{})}
    const interval=window.setInterval(update,5000)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange',update)
      invalidateRefresh()
    }
  },[refresh,invalidateRefresh])

  function progress(step:'icebreaker'|'scenario'|'skip'|'photo'|'end',value='',success?:string) {
    void act(async()=>{
      mutation.current=true
      invalidateRefresh()
      if (step==='photo'&&value==='no') setJourney(previous=>({...previous,photos:false}))
      try {
        const data=await api<Journey>('progress',{
          p_match:journey.id,p_step:step,p_value:value,
          p_photo_version:step==='photo'&&value==='yes' ? journey.own_photo_version : undefined,
        })
        if (step==='end') router.replace('/connections')
        else {
          setRefreshFailed(false)
          setJourney(data)
        }
      } catch(error) {
        if (isUnavailable(error)) { setClosed(true);return }
        throw error
      } finally { mutation.current=false }
    },success)
  }

  if (closed) return <Empty title="This connection is unavailable" href="/connections" label="Back to connections"/>
  const name=journey.other.name
  const iceDone=Boolean(journey.my_icebreaker&&journey.their_icebreaker)
  const scenarioDone=Boolean(journey.my_answer&&journey.their_answer)
  const photosVisible=journey.photos&&!refreshFailed
  return <div className="section-stack form-width journey-layout">
    <div className="journey-heading">
      <div className="match-motif" aria-hidden="true"><Heart size={27}/><Sparkles size={16}/><Sparkles size={12}/></div>
      <PageHeading title={`Get to know ${name}.`}>You both expressed interest. Take the guided route or agree to open a regular conversation.</PageHeading>
    </div>
    <ol className="journey-progress" aria-label="Journey progress">{[['Connected',true],['Icebreaker',iceDone],['Scenario',scenarioDone],['Chat',journey.chat]].map(([step,done])=><li key={String(step)} data-done={done}><span aria-hidden="true">{done?<Check size={13}/>:<span/>}</span>{step}{done&&<span className="sr-only"> complete</span>}</li>)}</ol>
    <div className="row-actions"><Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>void act(refresh)}><RefreshCw size={15}/> Refresh journey</Button><Link href="/connections" className="text-link">All connections</Link></div>
    <Feedback notice={notice}/>
    {refreshFailed&&<p role="status">Journey status could not refresh. Shared photos are hidden while access is checked.</p>}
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
          <fieldset><legend>What would you choose?</legend><div className="option-grid scenario-options">{journey.options.map(option=><label key={option}><input type="radio" name="scenario" required value={option}/>{option}</label>)}</div></fieldset>
          <Button type="submit" disabled={busy}>Submit scenario</Button>
        </form>}</>}
    </section>
    {betaEnabled&&<BetaActivities match={journey.id} shared={shared} providerReady={providerReady}/>}
    <section className="panel photo-sharing">
      <div className="photo-heading">
        <span className="photo-lock" aria-hidden="true"><Bloom/><LockKeyhole size={21}/></span>
        <div><h2>Photo sharing</h2><p>Both people decide separately. You can chat with photos hidden.</p></div>
      </div>
      {scenarioDone&&<div className="form-stack">
        {!journey.photo_enabled?<p>Photo participation is disabled. <Link className="text-link" href="/settings">Manage privacy settings</Link>.</p>:
          !journey.has_photo?<p><Link className="text-link" href="/profile">Upload a photo</Link> if you’d like the option to share it.</p>:
          <>
            {!journey.my_photo&&journey.own_photo_version&&<Photo person={journey.me} version={journey.own_photo_version}
              alt="Preview of the photo you would share" size={96} onReady={()=>setPreviewedVersion(journey.own_photo_version ?? undefined)}/>}
            <div className="row-actions">
              {journey.my_photo!==true&&<Button type="button" size="small"
                disabled={busy||!journey.own_photo_version||previewedVersion!==journey.own_photo_version}
                onClick={()=>progress('photo','yes','Your choice was saved.')}>Agree to reveal</Button>}
              {journey.my_photo!==false&&<Button type="button" size="small" variant="outline" disabled={busy}
                onClick={()=>progress('photo','no','Your photo will stay private.')}>{journey.my_photo?'Withdraw photo permission':'Keep photos private'}</Button>}
            </div>
          </>}
        {journey.my_photo===true&&!journey.photos&&<p>Your permission is saved. Photos stay hidden until both people agree.</p>}
        {journey.my_photo===false&&<p>You chose to keep photos private.</p>}
      </div>}
      {!scenarioDone&&<p>Photo sharing becomes available after both people answer the shared scenario.</p>}
      {photosVisible&&<>
        <p className="inline-status photo-agreement"><Check size={16} aria-hidden="true"/> Both people agreed to reveal.</p>
        <div className="journey-photos"><figure><Photo person={journey.me} match={journey.id} alt="Your shared photo"/><figcaption>You</figcaption></figure><figure><Photo person={journey.other.id} match={journey.id} alt={`${name}’s shared photo`}/><figcaption>{name}</figcaption></figure></div>
      </>}
    </section>
    {journey.chat?<Chat match={journey.id} me={journey.me} other={journey.other.id} name={name}/>:<section className="panel"><h2>Continue to chat</h2><p>After the shared scenario, chat is available automatically. You can also both choose to skip the activities and open chat now.</p>
      <div className="row-actions mt-3">{journey.skipped?<>
        <p>Your choice is saved. Waiting for their choice.</p>
        <Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>progress('skip','no','Chat request withdrawn.')}>Withdraw chat request</Button>
      </>:<Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>progress('skip','', 'Your preference to open chat is saved.')}><MessageCircle size={15}/>Choose to open chat</Button>}</div>
    </section>}
    <SafetyActions target={journey.other.id} onBlocked={()=>router.replace('/connections')} onEnd={()=>progress('end')}/>
  </div>
}

export function Chat({match,me,other,name}:{match:string;me:string;other:string;name:string}) {
  const [messages,setMessages]=useState<Message[]>([])
  const [older,setOlder]=useState(true)
  const [initial,setInitial]=useState(true)
  const [refreshProblem,setRefreshProblem]=useState(false)
  const [unavailable,setUnavailable]=useState(false)
  const [reported,setReported]=useState<number>()
  const [draft,setDraft]=useState('')
  const [otherTyping,setOtherTyping]=useState(false)
  const lastPulse=useRef(-Infinity)
  function sendTypingPulse(text:string) {
    const now=performance.now()
    if (!betaEnabled||!text.trim()||now-lastPulse.current<2500) return
    lastPulse.current=now
    void api('beta-typing',{p_match:match}).catch(()=>{
      if(lastPulse.current===now)lastPulse.current=-Infinity
    })
  }
  const pendingSend=useRef<{id:string;body:string}|undefined>(undefined)
  const {act,busy,notice}=useFeedback()
  const history=useRef<HTMLDivElement>(null)
  const revoked=useRef(false)
  const typingTimer=useRef<number|undefined>(undefined)
  const typingRevision=useRef(0)
  const discardTyping=useCallback(()=>{
    typingRevision.current++
    window.clearTimeout(typingTimer.current)
  },[])
  const showTyping=useCallback((duration:number)=>{
    window.clearTimeout(typingTimer.current)
    const visible=!revoked.current&&Number.isFinite(duration)&&duration>0
    setOtherTyping(visible)
    if(visible)typingTimer.current=window.setTimeout(()=>setOtherTyping(false),Math.min(duration,7000))
  },[])
  const invalidate=useCallback(()=>{
    revoked.current=true
    setMessages([])
    setDraft('')
    setUnavailable(true)
  },[])
  const merge=useCallback((received:Message[])=>{
    if (revoked.current) return
    setMessages(existing=>{
      const ordered=new Map(existing.map(message=>[message.id,message]))
      received.forEach(message=>ordered.set(message.id,message))
      return Array.from(ordered.values()).sort((a,b)=>a.id-b.id)
    })
  },[])

  const refresh=useCallback(async()=>{
    if (revoked.current) return
    try {
      let latest:Message[]
      if(betaEnabled){
        const version=++typingRevision.current
        const began=performance.now()
        const state=await api<{messages:Message[];typing_ms:number}>('beta-chat-snapshot',{p_match:match})
        latest=state.messages
        if(version===typingRevision.current)showTyping(state.typing_ms-(performance.now()-began))
      } else latest=await api<Message[]>('messages',{p_match:match})
      merge(latest)
      if (latest.length<40) setOlder(false)
      setInitial(false)
      setRefreshProblem(false)
    } catch(error) {
      if (isUnavailable(error)) invalidate()
      else { setRefreshProblem(true);throw error }
    }
  },[match,merge,invalidate,showTyping])

  useEffect(()=>{
    const update=()=>void refresh().catch(()=>{})
    update()
    const db=realtimeClient()
    let subscription:RealtimeChannel|undefined
    let disposed=false
    if (db) {
      void (async()=>{
        // The subscriber needs an authenticated token before it joins the RLS-filtered publication.
        if (!await authenticateRealtime(db)||disposed) return
        const channel=db.channel(`connection-${match}`)
          .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:`match_id=eq.${match}`},event=>{
            if(betaEnabled&&event.new.sender===other){
              typingRevision.current++
              showTyping(0)
            }
            update()
          })
        if (betaEnabled) {
          channel.on('postgres_changes',{event:'*',schema:'public',table:'beta_typing',filter:`match_id=eq.${match}`},event=>{
            if (disposed||revoked.current||!('user_id' in event.new)||event.new.user_id!==other) return
            const remaining=7000-(Date.parse(event.commit_timestamp)-Date.parse(event.new.pulse_at))
            if (!Number.isFinite(remaining)||remaining<=0) return
            typingRevision.current++
            showTyping(remaining)
          })
        }
        subscription=channel.subscribe(status=>{if (status==='SUBSCRIBED') update()})
      })().catch(()=>{})
    }
    const timer=window.setInterval(()=>{if (!document.hidden) update()},6000)
    const resume=()=>{if (!document.hidden&&navigator.onLine) update()}
    window.addEventListener('online',resume)
    document.addEventListener('visibilitychange',resume)
    return ()=>{
      disposed=true
      window.clearInterval(timer)
      discardTyping()
      window.removeEventListener('online',resume)
      document.removeEventListener('visibilitychange',resume)
      if(db&&subscription) void db.removeChannel(subscription)
    }
  },[match,other,refresh,showTyping,discardTyping])

  const latest=messages.at(-1)?.id
  useEffect(()=>{
    if (!latest) return
    const log=history.current
    if (log) log.scrollTop=log.scrollHeight
    let reported=false
    let retried=false
    let retry:number|undefined
    const markVisible=()=>{
      if (reported||document.hidden||!navigator.onLine) return
      reported=true
      void api('read',{p_match:match,p_through:latest}).catch(error=>{
        reported=false
        if (isUnavailable(error)) invalidate()
        else if (!retried) {
          retried=true
          retry=window.setTimeout(markVisible,1500)
        }
      })
    }
    markVisible()
    document.addEventListener('visibilitychange',markVisible)
    window.addEventListener('online',markVisible)
    return ()=>{
      window.clearTimeout(retry)
      document.removeEventListener('visibilitychange',markVisible)
      window.removeEventListener('online',markVisible)
    }
  },[latest,match,invalidate])

  function olderMessages() {
    const first=messages[0]
    if (!first) return
    void act(async()=>{
      try {
        const previous=await api<Message[]>('messages',{p_match:match,p_before:first.id})
        merge(previous)
        setOlder(previous.length===40)
      } catch(error) {
        if (isUnavailable(error)) invalidate()
        else throw error
      }
    })
  }
  function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void act(async()=>{
      try {
        const body=draft.trim()
        if (!pendingSend.current||pendingSend.current.body!==body) pendingSend.current={id:crypto.randomUUID(),body}
        const sent=await api<Message>('send',{p_match:match,p_body:body,p_client_id:pendingSend.current.id})
        pendingSend.current=undefined
        merge([sent])
        setDraft('')
      } catch(error) {
        if (isUnavailable(error)) invalidate()
        else throw error
      }
    })
  }

  return <section className="panel chat-panel" aria-label={`Chat with ${name}`}><header className="chat-heading"><Avatar name={name}/><h2>Conversation with {name}</h2></header>
    {unavailable?<p>Conversation unavailable.</p>:<>
      {older&&messages.length>0&&<Button type="button" size="small" variant="ghost" disabled={busy} onClick={olderMessages}>Load older messages</Button>}
      {refreshProblem&&<p role="status">Messages could not refresh. Retrying shortly.</p>}
      <div ref={history} className="chat-scroll" role="log" aria-label="Message history" aria-busy={initial&&!refreshProblem}>
        {initial?(refreshProblem?
          <Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>void act(refresh)}>Retry loading messages</Button>:
          <div className="chat-skeleton" aria-hidden="true"><div className="skeleton"/><div className="skeleton"/></div>):messages.length===0?<p className="chat-empty">Start with a message about something you have in common.</p>:messages.map(message=><div className={message.sender===me?'message mine':'message'} data-latest={message.id===latest} key={message.id}><p>{message.body}</p><small><time dateTime={message.created_at}>{new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date(message.created_at))}</time>{message.sender===other&&<button type="button" onClick={()=>setReported(message.id)}>Report message</button>}</small></div>)}
      </div>
      {betaEnabled&&otherTyping&&<p className="inline-status" role="status">{name} is typing…</p>}
      {reported&&<div><SafetyActions key={reported} message={reported} target={other}/><Button size="small" type="button" variant="ghost" onClick={()=>setReported(undefined)}>Close message report</Button></div>}
      {betaEnabled&&<details className="chat-starter"><summary className="text-link">Conversation starters</summary>
        <div className="row-actions">{['What was a small highlight of your week?','What is a favourite way to spend a free hour?','What is something you want to try this year?'].map(prompt=>
          <Button key={prompt} type="button" size="small" variant="outline" disabled={busy||Boolean(draft.trim())} onClick={()=>setDraft(prompt)}>{prompt}</Button>)}</div></details>}
      <form className="form-stack chat-composer" onSubmit={send}><label>Message<textarea disabled={busy||initial} value={draft} onChange={event=>setDraft(event.target.value)} onInput={event=>sendTypingPulse(event.currentTarget.value)} maxLength={1500} required/></label><Button type="submit" disabled={initial||busy||!draft.trim()}>Send message</Button></form>
    </>}
    <Feedback notice={notice}/>
  </section>
}

export function MessageList({connections,me,selected}:{connections:Connection[];me:string;selected?:string}) {
  const [live,setLive]=useState<{initial:Connection[];rows:Connection[]}>()
  const refresh=useCallback(async()=>setLive({initial:connections,rows:(await api<Connections>('connections')).matches}),[connections])
  useAccountRefresh(refresh)
  const chats=(live?.initial===connections?live.rows:connections).filter((match):match is Connection & {other_id:string}=>match.chat&&!match.ended&&match.other_id!==null)
  const active=selected ? chats.find(match=>match.id===selected) : chats[0]
  const router=useRouter()
  const {act,notice}=useFeedback()
  function end(match:string) {
    void act(async()=>{await api('progress',{p_match:match,p_step:'end'});router.replace('/connections')})
  }
  return <div className="section-stack"><PageHeading title="Your messages.">Conversations open after the shared scenario or when you both choose to skip to chat.</PageHeading><Feedback notice={notice}/>
    {active?<><nav className="conversation-tabs" aria-label="Conversations">{chats.map(match=><Button asChild size="small" key={match.id} variant={match.id===active.id?'primary':'outline'}><Link href={`/messages?match=${match.id}`} aria-current={match.id===active.id?'page':undefined}><Avatar name={match.name}/>{match.name}{match.unread>0?` · ${match.unread} unread`:''}</Link></Button>)}</nav>
    <div className="identity"><Avatar name={active.name}/><Link className="text-link" href={`/journey/${active.id}`}>View journey with {active.name}</Link></div>
    <Chat key={active.id} match={active.id} me={me} other={active.other_id} name={active.name}/><SafetyActions key={`safety-${active.id}`} target={active.other_id} onBlocked={()=>router.replace('/connections')} onEnd={()=>end(active.id)}/></>:
    <Empty title={selected?'This conversation is unavailable':'No open conversations'} href={selected?'/messages':'/connections'} label={selected?'See messages':'See your connections'}/>}
  </div>
}
