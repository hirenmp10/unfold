'use client'
import {useState,type FormEvent} from 'react'
import {api} from '@/lib/browser'
import {Feedback,useFeedback} from './feedback'
import {Button} from './ui/button'

export function BetaBio({initial}:{initial:string}) {
  const [body,setBody]=useState(initial)
  const {act,busy,notice}=useFeedback()
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void act(async()=>setBody(await api<string>('beta-bio',{p_body:body})),'Bio saved.')
  }
  return <section className="panel form-width">
    <h2>Personal bio</h2>
    <p>Keep a draft here before choosing what to share in your profile prompt.</p>
    <form className="form-stack" onSubmit={save}>
      <label>Private bio<textarea value={body} onChange={event=>setBody(event.target.value)} maxLength={450}/></label>
      <Feedback notice={notice}/>
      <Button type="submit" disabled={busy}>Save bio</Button>
    </form>
  </section>
}
