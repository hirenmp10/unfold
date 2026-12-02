'use client'
import {useEffect,useState,type FormEvent} from 'react'
import Link from 'next/link'
import {Bell,CalendarHeart,HeartHandshake,MessageCircle,Sparkles} from 'lucide-react'
import {api} from '@/lib/browser'
import {budgets,themes,tones,type AssistantResult} from '@/lib/beta-assistant'
import {cities,interests} from '@/lib/options'
import {PageHeading} from './shell'
import {Feedback,useFeedback} from './feedback'
import {Button} from './ui/button'

const tools=[
  {value:'muse',name:'Muse',help:'Draft a profile line about an interest you choose.',icon:Sparkles},
  {value:'connect',name:'Connect',help:'Explain the preference score for one current recommendation.',icon:HeartHandshake},
  {value:'spark',name:'Spark',help:'Draft an icebreaker on a theme you choose.',icon:MessageCircle},
  {value:'moments',name:'Moments',help:'Explore public date activity ideas. Venue details are unverified.',icon:CalendarHeart},
] as const

export function BetaStudio({suggested,plus,providerReady}:{suggested:{id:string;name:string}[];plus:boolean;providerReady:boolean}) {
  const [tool,setTool]=useState<(typeof tools)[number]['value']>('muse')
  const [result,setResult]=useState<AssistantResult|null>(null)
  const {act,busy,notice}=useFeedback()
  function generate(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    setResult(null)
    void act(async()=>setResult(await api<AssistantResult>('beta-assistant',{
      ...Object.fromEntries(input.entries()),tool,useProvider:input.has('useProvider'),
    })))
  }
  return <div className="section-stack form-width">
    <PageHeading title="UNFOLD Studio.">Draft something you can make your own. Review every suggestion before using it.</PageHeading>
    <div className="beta-tool-grid" role="group" aria-label="Writing tools">
      {tools.map(({value,name,icon:Icon})=><Button key={value} type="button" variant={tool===value?'primary':'outline'}
        aria-pressed={tool===value} disabled={busy} onClick={()=>{setTool(value);setResult(null)}}><Icon size={17} aria-hidden="true"/>{name}</Button>)}
    </div>
    <section className="panel">
      <p>{tools.find(item=>item.value===tool)?.help}</p>
      {tool==='connect'&&!suggested.length?<p className="mt-3">A current eligible recommendation is needed. <Link href="/discover" className="text-link">Go to Discover</Link>.</p>:
        <form key={tool} className="form-stack" onSubmit={generate}>
          {(tool==='muse'||tool==='moments')&&<Choice label="Interest" name="topic" values={interests}/>}
          {tool==='muse'&&<Choice label="Tone" name="tone" values={tones}/>}
          {tool==='spark'&&<Choice label="Conversation theme" name="theme" values={themes}/>}
          {tool==='moments'&&<><Choice label="City" name="city" values={cities}/><Choice label="Budget" name="budget" values={budgets}/></>}
          {tool==='connect'&&<label>Recommendation<select name="recommendation">{suggested.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
          {plus&&providerReady&&<label className="check-label">
            <input type="checkbox" name="useProvider"/>
            <span>Allow Gemini to process the selected options or derived compatibility factors for this request. Google’s free service may use submitted input and outputs to improve its products. We send only the listed options or factors.</span>
          </label>}
          {!providerReady&&<p>Rule-based suggestions are available. Live generation requires an approved provider.</p>}
          <Button type="submit" disabled={busy}>{busy?'Preparing suggestions…':'Get suggestions'}</Button>
        </form>}
      <Feedback notice={notice}/>
    </section>
    {result&&<section className="panel section-stack" aria-live="polite">
      <h2>{result.source==='gemini'?'Gemini suggestions':'Rule-based suggestions'}</h2>
      {result.suggestions.map((suggestion,index)=><label key={index}>Editable suggestion {index+1}
        <textarea defaultValue={suggestion}/>
      </label>)}
    </section>}
  </div>
}

function Choice({label,name,values}:{label:string;name:string;values:readonly string[]}) {
  return <label>{label}<select name={name}>{values.map(item=><option key={item}>{item}</option>)}</select></label>
}

type BetaNotice={match:string;kind:'match'|'scenario'|'messages';name:string;at:string;unread:number;seen:boolean}
const noticeTitles={match:'New match',scenario:'Scenario complete',messages:'Unread messages'}

export function BetaNotifications({initial,enabled}:{initial:BetaNotice[];enabled:boolean}) {
  const [notices,setNotices]=useState(initial)
  const {act,busy,notice}=useFeedback()
  useEffect(()=>{
    if (!enabled) return
    const refresh=()=>{if (!document.hidden) void api<BetaNotice[]>('beta-notices').then(setNotices,()=>{})}
    const timer=window.setInterval(refresh,25000)
    return ()=>window.clearInterval(timer)
  },[enabled])
  return <div className="section-stack form-width">
    <PageHeading title="Notifications.">See new connections, unread messages and completed scenarios.</PageHeading>
    <Feedback notice={notice}/>
    {!enabled?<p>Notifications are paused. <Link className="text-link" href="/settings">Manage preferences</Link>.</p>:
      notices.length===0?<section className="panel"><Bell aria-hidden="true"/><h2>You’re caught up.</h2><p>Updates appear as your connections progress.</p></section>:
      <section className="panel">{notices.map(item=><div className="list-row" key={item.match+item.kind}>
        <div><strong>{noticeTitles[item.kind]} · {item.name}</strong>
          <p>{item.kind==='messages'?`${item.unread} unread`:item.seen?'Seen':'New'}</p>
          <Link href={item.kind==='messages'?`/messages?match=${item.match}`:`/journey/${item.match}`} className="text-link">Open {item.kind==='messages'?'conversation':'journey'}</Link>
        </div>
        {!item.seen&&item.kind!=='messages'&&<Button variant="outline" size="small" disabled={busy} onClick={()=>void act(async()=>{
          await api('beta-notice-read',{p_match:item.match,p_kind:item.kind})
          setNotices(await api<BetaNotice[]>('beta-notices'))
        })}>Mark as seen</Button>}
      </div>)}</section>}
  </div>
}
