'use client'
import {useState,type FormEvent} from 'react'
import {MessageSquare} from 'lucide-react'
import {api} from '@/lib/browser'
import {Button} from './ui/button'
import {Feedback,useFeedback} from './feedback'

const categories=['Discovery','Journey','Messages','Profile','Accessibility','Reliability','Other']
export type FeedbackItem={id:number;category:string;rating:number;body:string;reviewed:boolean;wrote_at:string}

export function BetaFeedbackForm() {
  const [sent,setSent]=useState(false)
  const {act,busy,notice}=useFeedback()
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    void act(async()=>{
      await api('beta-feedback',{p_category:fields.get('category'),p_rating:Number(fields.get('rating')),p_body:fields.get('body')})
      setSent(true)
    },'Thank you for helping us improve UNFOLD.')
  }
  return <details className="panel beta-feedback-form">
    <summary className="details-trigger"><MessageSquare size={19}/> Share feedback</summary>
    {sent?<Button type="button" variant="outline" size="small" onClick={()=>setSent(false)}>Share another thought</Button>:
      <form onSubmit={submit} className="form-stack">
        <p>This is voluntary. Leave out people’s names, private conversations and passwords. Use the report controls for safety concerns.</p>
        <div className="two-col">
          <label>Topic<select name="category">{categories.map(item=><option key={item}>{item}</option>)}</select></label>
          <label>Your experience<select name="rating" defaultValue="" required><option value="">Choose a rating</option>{[1,2,3,4,5].map(rating=><option key={rating} value={rating}>{rating} of 5</option>)}</select></label>
        </div>
        <label>What should we improve?<textarea name="body" required minLength={10} maxLength={800}/></label>
        <Button type="submit" size="small" disabled={busy}>Send feedback</Button>
      </form>}
    <Feedback notice={notice}/>
  </details>
}

export function BetaFeedbackQueue({initial}:{initial:FeedbackItem[]}) {
  const [items,setItems]=useState(initial)
  const {act,busy,notice}=useFeedback()
  return <section className="panel section-stack">
    <h2>Product feedback</h2>
    {items.length===0&&<p>No feedback to review yet.</p>}
    {items.map(item=><article key={item.id} className="prompt-box section-stack">
      <p><strong>{item.category}</strong> · {item.rating} of 5 {item.reviewed?'· Reviewed':''}</p><p className="preserve-lines">{item.body}</p>
      {!item.reviewed&&<Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>void act(async()=>{
        setItems(await api('beta-feedback-queue',{p_id:item.id}))
      },'Feedback marked as reviewed.')}>Mark reviewed</Button>}
    </article>)}
    <Feedback notice={notice}/>
  </section>
}
