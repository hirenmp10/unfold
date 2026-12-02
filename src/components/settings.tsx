'use client'
import Link from 'next/link'
import { useState,type FormEvent } from 'react'
import { Download, ShieldCheck, Sparkles } from 'lucide-react'
import {BetaFeedbackForm} from './beta-feedback'
import {MemberSafety,type SafetyAction} from './trust-centre'
import {betaEnabled} from '@/lib/beta'
import { api } from '@/lib/browser'
import type { AdminData,Member,Person } from '@/lib/model'
import { Empty } from './connections'
import { Feedback,useFeedback } from './feedback'
import { PageHeading } from './shell'
import { Button } from './ui/button'

export function Settings({initial,initialBlocks,safety=[]}:{initial:Member;initialBlocks:Person[];safety?:SafetyAction[]}) {
  const [member,setMember]=useState(initial)
  const [blocked,setBlocked]=useState(initialBlocks)
  const [confirmation,setConfirmation]=useState('')
  const {busy,notice,act}=useFeedback()
  function update(key:'p_discovery'|'p_photo'|'p_notifications',value:boolean) {
    void act(async()=>setMember(await api<Member>('settings',{[key]:value})),'Preference saved.')
  }
  function exportData() {
    void act(async()=>{
      const data=await api<Record<string,unknown>>('export')
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      const anchor=document.createElement('a')
      anchor.href=url
      anchor.download='unfold-personal-data.json'
      anchor.click()
      window.setTimeout(()=>URL.revokeObjectURL(url),2000)
    },'Personal data export prepared.')
  }
  function remove(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void act(async()=>{await api('delete',{confirm:confirmation});window.location.replace('/')})
  }
  return <div className="section-stack form-width">
    <PageHeading title="Settings and safety.">Manage what you share, who can reach you, and what happens to your data.</PageHeading><Feedback notice={notice}/>
    {member.suspended&&<p role="status">This account is suspended. You can delete your account or contact <Link className="text-link" href="/support">Support</Link>.</p>}
    {!member.deleting&&!member.suspended&&<>
      {betaEnabled&&<div className="settings-shortcuts row-actions">
        <Button asChild size="small" variant="outline"><Link href="/notifications">Notification preferences</Link></Button>
        <Button asChild size="small" variant="outline"><Link href="/install">Installation help</Link></Button>
        <Button asChild size="small" variant="outline"><Link href="/premium">UNFOLD Plus</Link></Button>
      </div>}
      <section className="panel"><h2>Discovery and privacy</h2>
        <div className="form-stack">
          <label className="check-label"><input type="checkbox" checked={member.discovery} disabled={busy} onChange={event=>update('p_discovery',event.target.checked)}/><span>Show my profile in recommendations<small className="block">Turn this off to pause new introductions. Existing connections continue.</small></span></label>
          <label className="check-label"><input type="checkbox" checked={member.photo_enabled} disabled={busy} onChange={event=>update('p_photo',event.target.checked)}/><span>Allow me to choose photo sharing in a journey<small className="block">Turn this off to revoke all your existing photo-sharing choices.</small></span></label>
          <label className="check-label"><input type="checkbox" checked={member.notifications} disabled={busy} onChange={event=>update('p_notifications',event.target.checked)}/><span>Show unread message counts<small className="block">Your conversations remain available from Messages.</small></span></label>
        </div>
      </section>
      <section className="panel" id="safety"><h2><ShieldCheck size={21} className="inline"/> Safety</h2><p>Report a profile or message from the relevant recommendation or conversation. A block ends any existing connection.</p>
        <div className="row-actions mt-3"><Button asChild variant="outline" size="small"><Link href="/connections">Find a connection</Link></Button><Button asChild variant="outline" size="small"><Link href="/support">Help and support</Link></Button></div>
        <h3>Blocked users</h3>
        {blocked.length?blocked.map(person=><div className="list-row" key={person.id}><span>{person.name}</span><Button type="button" size="small" variant="outline" disabled={busy}
          onClick={()=>void act(async()=>{await api('block',{p_target:person.id,p_enabled:false});setBlocked(old=>old.filter(item=>item.id!==person.id))},'Profile unblocked.')}>Unblock</Button></div>):<p>You have no blocked profiles.</p>}
      </section>
      <section className="panel"><h2>Your data</h2><p>Download a JSON copy of your account, profile, consent records, responses, and messages you sent.</p>
        <Button className="mt-3" type="button" variant="outline" onClick={exportData} disabled={busy}><Download size={17}/> Download personal data</Button>
      </section>
    </>}
    {betaEnabled&&<MemberSafety initial={safety}/>}
    {betaEnabled&&!member.suspended&&!member.deleting&&<BetaFeedbackForm/>}
    <section className="panel"><h2>Delete account</h2>
      {member.is_demo?<p>Shared evaluator accounts are reset by the demo maintainer.</p>:<><p>{member.deleting?'Your account is closed. Confirm again to finish removing stored data.':'Deletion removes your profile, photos, connections and conversations. A reduced safety record may remain for accountability.'}</p>
        <form className="form-stack" onSubmit={remove}><label>Type DELETE to confirm<input value={confirmation} onChange={event=>setConfirmation(event.target.value)} autoComplete="off"/></label>
          <Button type="submit" variant="danger" disabled={busy||confirmation!=='DELETE'}>{member.deleting?'Retry deletion':'Permanently delete account'}</Button>
        </form></>}
    </section>
  </div>
}

export function Premium({initial}:{initial:Member}) {
  const [plan,setPlan]=useState(initial.plan)
  const {busy,notice,act}=useFeedback()
  function select(next:Member['plan']) {
    void act(async()=>setPlan((await api<Member>('plan',{p_plan:next})).plan),next?'Demo preference saved. No payment was collected.':'Demo subscription cleared.')
  }
  return <div className="section-stack form-width"><PageHeading title="UNFOLD Plus.">Explore a proposed subscription. This is an evaluator simulation and never requests payment details.</PageHeading>
    <Feedback notice={notice}/>
    <div className="two-col"><section className="panel"><h2>Free</h2><p>Daily introductions, full connection journeys, chat and all safety settings.</p></section><section className="panel"><h2><Sparkles size={20} className="inline"/> Potential Plus features</h2><p>Additional preferences, deeper explanations and optional relationship reflection tools. Pricing and features are hypotheses.</p></section></div>
    <section className="panel"><h2>Try a plan</h2><p>{plan?`Current demo selection: ${plan}.`:'Choose one of the proposed plans to see the demo state.'}</p><div className="row-actions mt-3">
      <Button type="button" disabled={busy||plan==='monthly'} onClick={()=>select('monthly')}>Simulate ₹199 monthly</Button>
      <Button type="button" variant="outline" disabled={busy||plan==='quarterly'} onClick={()=>select('quarterly')}>Simulate ₹499 quarterly</Button>
      {plan&&<Button type="button" variant="ghost" disabled={busy} onClick={()=>select(null)}>Clear selection</Button>}
    </div></section>
  </div>
}

export function Moderation({initial}:{initial:AdminData}) {
  const [data,setData]=useState(initial)
  const [confirm,setConfirm]=useState<number>()
  const {busy,notice,act}=useFeedback()
  function action(id:number,next:string) {
    void act(async()=>{await api('moderate',{p_report:id,p_action:next});setData(await api<AdminData>('admin'));setConfirm(undefined)},'Moderation action saved.')
  }
  return <div className="section-stack"><PageHeading title="Moderation.">{data.demo?'Fictional evaluator queue and demo activity.':'Reports and aggregate product activity for this cohort.'}</PageHeading>
    <Feedback notice={notice}/>
    <div className="cards">{Object.entries(data.metrics).map(([label,value])=><div className="panel" key={label}><small>{label}</small><h2>{value}</h2></div>)}</div>
    <section className="section-stack"><h2 className="subheading">Report queue</h2>{data.reports.length?data.reports.map(report=><article key={report.id} className="panel">
      <div className="section-title"><h3>{report.reason} · {report.subject||'Removed account'}</h3><span className="pill">{report.status}</span></div>
      <small>{new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(report.created_at))}</small>
      {report.notes&&<p>{report.notes}</p>}
      {report.evidence&&<div className="prompt-box mt-3"><small>Reported message</small><p>{report.evidence}</p></div>}
      <div className="row-actions mt-3">{(['open','reviewing','resolved'] as const).filter(status=>status!==report.status).map(status=><Button key={status} variant="outline" size="small" type="button" disabled={busy}
        onClick={()=>action(report.id,status)}>{status==='open'?'Reopen':status==='reviewing'?'Mark reviewing':'Resolve report'}</Button>)}
        {report.modifiable&&<Button type="button" variant={report.suspended?'ghost':'danger'} size="small" disabled={busy} onClick={()=>report.suspended?action(report.id,'restore'):setConfirm(report.id)}>{report.suspended?'Restore account':'Suspend account'}</Button>}
      </div>
      {confirm===report.id&&<div className="row-actions mt-3"><p>Confirm suspension of {report.subject}?</p><Button type="button" variant="danger" size="small" onClick={()=>action(report.id,'suspend')} disabled={busy}>Confirm suspension</Button><Button type="button" variant="ghost" size="small" onClick={()=>setConfirm(undefined)}>Cancel</Button></div>}
      {report.history.length>0&&<details className="mt-3"><summary className="text-link">Action history</summary><ul className="list">{report.history.map((entry,index)=><li key={index}>{entry.action} · <time dateTime={entry.created_at}>{new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(entry.created_at))}</time></li>)}</ul></details>}
    </article>):<Empty title="No reports in the queue"/>}</section>
  </div>
}
