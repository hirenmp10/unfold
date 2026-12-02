'use client'
import {useCallback,useRef,useState,type FormEvent} from 'react'
import {HeartHandshake,Layers3,Sparkles} from 'lucide-react'
import {api} from '@/lib/browser'
import {themes,type AssistantResult} from '@/lib/beta-assistant'
import {Button} from './ui/button'
import {Feedback,useFeedback} from './feedback'
import {useAccountRefresh} from './account-refresh'

const activities=[
  ['this-or-that','This or That','A free hour appears. What would you share?',['A long walk','A favourite song','Something we both make']],
  ['would-you-rather','Would You Rather','What would you do to turn an ordinary evening into a memory?',['Find a new place for dessert','Invent a two-person game','Make dinner from what we have']],
  ['ideal-weekend','Ideal Weekend','What sounds like a weekend you would actually look forward to?',['One shared plan, plenty of space','A day outdoors','A quiet afternoon learning something']],
  ['first-date','First Date Choices','Where would conversation feel easiest on a first date?',['A familiar café','A walk in a busy park','An exhibition with time to talk']],
  ['shared-story','Shared Story','Our evening takes a small, unexpected turn. What happens next?',['We follow the music outside','We find a handwritten recommendation','We change course and try something new']],
  ['guess','Guess Their Answer','Choose a gesture you would enjoy, then guess their choice.',['A thoughtful voice note','A plan made in advance','A spontaneous check-in']],
  ['conversation','Conversation Cards','What feels easiest to talk about when you are getting to know someone?',['A recent little win','A favourite ritual','Something I changed my mind about']],
  ['challenge','Compatibility Challenge','You want different things after a busy week. What would you try?',['Name what matters to each of us','Take turns choosing','Check back in after some space']],
] as const
const titles=activities.map(entry=>entry[0])

export function BetaActivities({match,shared,providerReady}:{match:string;shared:string[];providerReady:boolean}) {
  const [index,setIndex]=useState(0)
  const [opened,setOpened]=useState(false)
  const [result,setResult]=useState<{card:string;mine:number|null;theirs:number|null}>()
  const [prompt,setPrompt]=useState<AssistantResult>()
  const {act,busy,notice}=useFeedback()
  const revision=useRef(0)
  const [card,title,question,choices]=activities[index]
  const update=useCallback(async(answer?:number)=>{
    const stamp=++revision.current
    const response=await api<{mine:number|null;theirs:number|null}>('beta-activity',{p_match:match,p_card:card,p_answer:answer})
    if(stamp===revision.current)setResult({card,...response})
  },[match,card])
  const refresh=useCallback(()=>update(),[update])
  useAccountRefresh(refresh,15000,opened)
  const answers=result?.card===card?result:undefined

  function show(next:number) {
    const name=titles[next]
    const stamp=++revision.current
    setOpened(true)
    setIndex(next)
    void act(async()=>{
      const value=await api<{mine:number|null;theirs:number|null}>('beta-activity',{p_match:match,p_card:name})
      if(stamp===revision.current)setResult({card:name,...value})
    })
  }
  function suggest(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    void act(async()=>setPrompt(await api<AssistantResult>('beta-assistant',{tool:'spark',theme:themes[index%themes.length],useProvider:form.has('provider')})))
  }

  function submitGuess(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const answer=Number(form.get('choice'))*3+Number(form.get('guess'))
    void act(()=>update(answer),'Choice saved.')
  }
  const mine=answers?.mine??null
  const theirs=answers?.theirs??null

  return <section className="panel section-stack optional-activities">
    <header><h2><Layers3 size={21} className="inline"/> A little more to talk about</h2><p>Play a card together any time. You can also go straight to the rest of your journey.</p></header>
    {shared.length>0&&<p className="prompt-box">You both enjoy {shared.join(', ')}. What would a favourite version of that look like for each of you?</p>}
    {!opened?<Button type="button" variant="outline" size="small" onClick={()=>show(0)}>Open conversation cards</Button>:<>
      <label>Activity<select value={index} disabled={busy} onChange={event=>show(Number(event.target.value))}>{activities.map((entry,i)=><option key={entry[0]} value={i}>{entry[1]}</option>)}</select></label>
      <h3>{title}</h3><p>{question}</p>
      {mine!==null?<div className="prompt-box">
        <p>Your choice · {choices[card==='guess'?Math.floor(mine/3):mine]}</p>
        {card==='guess'&&<p>Your guess · {choices[mine%3]}</p>}
        {theirs===null?<small>Their choice appears after they answer.</small>:<>
          <p>Their choice · {choices[card==='guess'?Math.floor(theirs/3):theirs]}</p>
          {card==='guess'&&<><p>Their guess · {choices[theirs%3]}</p><p>{Math.floor(theirs/3)===mine%3?'You guessed their choice.':'You learned something new about their choice.'}</p></>}
          <p>Ask each other what made that option feel right.</p>
        </>}
      </div>:card==='guess'?<form key={card} className="form-stack" onSubmit={submitGuess}>
        <label>Your choice<select name="choice" defaultValue="" required><option value="">Choose a gesture</option>{choices.map((choice,i)=><option key={choice} value={i}>{choice}</option>)}</select></label>
        <label>Your guess<select name="guess" defaultValue="" required><option value="">Guess their choice</option>{choices.map((choice,i)=><option key={choice} value={i}>{choice}</option>)}</select></label>
        <Button type="submit" variant="outline" size="small" disabled={busy||!answers}>Save both choices</Button>
      </form>:<div className="row-actions">{choices.map((choice,i)=><Button key={choice} type="button" variant="outline" size="small" disabled={busy||!answers} onClick={()=>void act(()=>update(i),'Choice saved.')}>{choice}</Button>)}</div>}
      <p className="inline-status"><HeartHandshake size={16}/> Choices stay independent until you both answer.</p>
      <details><summary className="text-link">Find a follow-up question</summary>
        <form className="form-stack" onSubmit={suggest}>
          {providerReady&&<label className="check-label"><input type="checkbox" name="provider"/>Let Gemini use the general theme for this request.</label>}
          <Button type="submit" variant="outline" size="small" disabled={busy}><Sparkles size={16}/>Suggest a question</Button>
          {prompt&&<div role="status"><small>{prompt.source==='gemini'?'Gemini suggestion':'Local suggestion'}</small>{prompt.suggestions.map(item=><p key={item}>{item}</p>)}</div>}
        </form>
      </details>
    </>}
    <Feedback notice={notice}/>
  </section>
}
