'use client'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import Image from 'next/image'
import {ShieldCheck} from 'lucide-react'
import {api} from '@/lib/browser'
import {reasons} from '@/lib/options'
import {Button} from './ui/button'
import {Feedback,useFeedback} from './feedback'
import {PageHeading} from './shell'

export type TrustQueue={
  reports:{id:number;reason:string;status:string;notes:string;created_at:string;severity:string;subject:string|null;suspended:boolean;restricted:boolean;assigned:boolean;assigned_to_me:boolean;actionable:boolean}[]
  appeals:{id:number;statement:string;status:string;action:string;report_id:number;at:string}[]
}
export type CaseEvidence={evidence:string|null;actions:{action:string;reason:string;at:string}[]}
export type SafetyAction={id:number;action:string;reason:string;at:string;appeal:string|null}
type Factor={id:string;status:'verified'|'unverified'}
const labels:Record<string,string>={warn:'Warning',restrict:'Discovery restricted',lift_restriction:'Discovery restriction lifted',suspend:'Account suspended',restore:'Account restored'}
const statuses=['open','reviewing','resolved']
const severityChoices=['low','normal','high','urgent']
const actions=[['classify','Set severity'],['assign','Assign to myself'],['open','Reopen'],['reviewing','Start review'],['resolved','Resolve'],['warn','Issue warning'],['restrict','Restrict discovery'],['lift_restriction','Lift discovery restriction'],['suspend','Suspend account'],['restore','Restore account']]

export function AdminAuthenticator({verified}:{verified:boolean}) {
  const router=useRouter()
  const [factors,setFactors]=useState<Factor[]>()
  const [newFactor,setNewFactor]=useState<{id:string;qr:string;secret:string}>()
  const {act,busy,notice}=useFeedback()
  if(verified)return <p className="inline-status"><ShieldCheck size={17}/> Authenticator verified for this session</p>
  function status() {
    void act(async()=>setFactors((await api<{factors:Factor[]}>('beta-admin-mfa',{action:'status'})).factors))
  }
  function verify(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    void act(async()=>{
      await api('beta-admin-mfa',{action:'verify',factor:newFactor?.id??input.get('factor'),code:input.get('code')})
      setNewFactor(undefined)
      router.refresh()
    },'Administrator session verified.')
  }
  const existing=factors?.filter(f=>f.status==='verified')??[]
  return <section className="panel section-stack">
    <h2><ShieldCheck size={21} className="inline"/> Verify administrator access</h2>
    <p>Use an authenticator code to open the Trust and Safety Centre and review evidence.</p>
    {!factors?<Button type="button" onClick={status} disabled={busy}>Check authenticator</Button>:
      existing.length===0&&!newFactor?<Button type="button" disabled={busy} onClick={()=>void act(async()=>{
        setNewFactor(await api('beta-admin-mfa',{action:'enroll'}))
      })}>Set up an authenticator</Button>:
      <form className="form-stack" onSubmit={verify}>
        {newFactor?<div className="prompt-box">
          {newFactor.qr.startsWith('data:image/svg+xml;utf-8,')&&<Image src={newFactor.qr} unoptimized width={160} height={160} alt="Scan with your authenticator"/>}
          <p>Enter the setup key in your authenticator, or scan the QR code when it is shown.</p>
          <code>{newFactor.secret}</code>
        </div>:<label>Authenticator<select name="factor">{existing.map((item,index)=><option value={item.id} key={item.id}>Authenticator {index+1}</option>)}</select></label>}
        <label>Six-digit authenticator code<input name="code" required pattern="[0-9]{6}" autoComplete="one-time-code" maxLength={6} inputMode="numeric"/></label>
        <Button type="submit" disabled={busy}>Verify code</Button>
      </form>}
    <Feedback notice={notice}/>
  </section>
}

export function TrustCentre({initial,legacyProtected}:{initial:TrustQueue;legacyProtected:boolean}) {
  const router=useRouter()
  const [queue,setQueue]=useState(initial)
  const [filter,setFilter]=useState<{p_status?:string;p_kind?:string}>({})
  const [caseId,setCase]=useState<number>()
  const [caseEvidence,setEvidence]=useState<CaseEvidence>()
  const {act,busy,notice}=useFeedback()
  async function reload(f=filter) {setQueue(await api('beta-trust-queue',f))}
  function filterQueue(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    const next={p_status:String(input.get('status')??'')||undefined,p_kind:String(input.get('kind')??'')||undefined}
    setFilter(next);setCase(undefined);setEvidence(undefined)
    void act(()=>reload(next))
  }
  function review(event:FormEvent<HTMLFormElement>,report:number) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    void act(async()=>{
      await api('beta-trust-act',{p_report:report,p_action:input.get('action'),p_reason:input.get('reason'),p_severity:input.get('severity')})
      await reload()
      setEvidence(await api('beta-trust-evidence',{p_report:report}))
    },'Decision recorded.')
  }
  function decideAppeal(event:FormEvent<HTMLFormElement>,appeal:number) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    void act(async()=>{
      await api('beta-review-appeal',{p_appeal:appeal,p_approve:input.get('decision')==='approve',p_reason:input.get('reason')})
      await reload()
    },'Appeal reviewed.')
  }
  return <section className="section-stack">
    <PageHeading title="Trust and Safety Centre.">Review reports, record decisions and respond to appeals. Evidence is scoped to the selected report.</PageHeading>
    {!legacyProtected&&<div className="panel row-actions"><p>Protect legacy administration once every organizer has enrolled an authenticator.</p><Button size="small" type="button" variant="outline" disabled={busy} onClick={()=>void act(async()=>{
      await api('beta-require-admin-mfa');router.refresh()
    },'Administrator tools now require a verified second factor.')}>Require MFA for legacy tools</Button></div>}
    <Feedback notice={notice}/>
    <form className="panel discover-filter" onSubmit={filterQueue}>
      <label>Report status<select name="status"><option value="">All statuses</option>{statuses.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Category<select name="kind"><option value="">All categories</option>{reasons.map(x=><option key={x}>{x}</option>)}</select></label>
      <Button type="submit" size="small" variant="outline" disabled={busy}>Filter reports</Button>
    </form>
    <div className="section-stack">
      {!queue.reports.length&&<p>No reports in this queue.</p>}
      {queue.reports.map(report=><article className="panel section-stack" key={report.id}>
        <div className="section-title"><div><h2>{report.reason}</h2><p>{report.subject??'Account unavailable'} · {report.status} · {report.severity} priority</p></div>
          <span className="pill">{report.assigned_to_me?'Assigned to you':report.assigned?'Assigned':'Unassigned'}</span></div>
        {report.notes&&<p className="preserve-lines">{report.notes}</p>}
        <Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>void act(async()=>{
          setEvidence(await api('beta-trust-evidence',{p_report:report.id}));setCase(report.id)
        })}>Review evidence and actions</Button>
        {caseId===report.id&&caseEvidence&&<>
          {caseEvidence.evidence&&<blockquote className="prompt-box">{caseEvidence.evidence}</blockquote>}
          <form className="form-stack" onSubmit={event=>review(event,report.id)}>
            <div className="two-col">
              <label>Review action<select name="action">{actions.filter(([name])=>report.actionable||['classify','assign','open','reviewing','resolved'].includes(name)).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
              <label>Severity<select name="severity" defaultValue={report.severity}>{severityChoices.map(level=><option key={level}>{level}</option>)}</select></label>
            </div>
            <label>Decision reason<textarea name="reason" required minLength={8} maxLength={400}/><small>For account actions this reason is visible to the affected member. Leave out the reporter’s identity and private evidence.</small></label>
            <Button type="submit" size="small" disabled={busy}>Record decision</Button>
          </form>
          {caseEvidence.actions.length>0&&<details><summary>Protected decision history</summary><ul>{caseEvidence.actions.map((item,i)=><li key={i}>{item.action} · {new Date(item.at).toLocaleDateString('en-IN')} · {item.reason}</li>)}</ul></details>}
        </>}
      </article>)}
      {queue.reports.length>=40&&<Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>void act(async()=>{
        const previous=queue.reports.at(-1)
        if(!previous)return
        const next=await api<TrustQueue>('beta-trust-queue',{...filter,p_before:previous.id})
        if(!next.reports.length)throw new Error('No older reports in this queue.')
        setQueue(next);setCase(undefined);setEvidence(undefined)
      })}>Show older reports</Button>}
    </div>
    <section className="panel section-stack"><h2>Appeals</h2>
      {!queue.appeals.length&&<p>No appeals to review.</p>}
      {queue.appeals.map(item=><article className="prompt-box section-stack" key={item.id}><h3>{labels[item.action]??item.action} · {item.status}</h3><p className="preserve-lines">{item.statement}</p>
        {item.status==='pending'&&<form className="form-stack" onSubmit={event=>decideAppeal(event,item.id)}>
          <label>Appeal decision<select name="decision" required defaultValue=""><option value="">Choose a decision</option><option value="approve">Approve</option><option value="deny">Decline</option></select></label>
          <label>Review reason<textarea name="reason" minLength={8} maxLength={400} required/></label><Button type="submit" size="small" disabled={busy}>Review appeal</Button>
        </form>}
      </article>)}
    </section>
  </section>
}

export function MemberSafety({initial}:{initial:SafetyAction[]}) {
  const [items,setItems]=useState(initial)
  const [appealing,setAppealing]=useState<number>()
  const {act,busy,notice}=useFeedback()
  if(!items.length)return null
  return <section className="panel section-stack" id="account-decisions">
    <h2>Account decisions</h2>
    {items.map(item=><article key={item.id} className="prompt-box section-stack"><h3>{labels[item.action]??item.action}</h3><p>{item.reason}</p>
      {item.appeal?<p className="inline-status">Appeal · {item.appeal}</p>:['warn','restrict','suspend'].includes(item.action)&&
        (appealing!==item.id?<Button type="button" variant="outline" size="small" onClick={()=>setAppealing(item.id)}>Appeal this decision</Button>:
        <form className="form-stack" onSubmit={event=>{event.preventDefault();const statement=new FormData(event.currentTarget).get('statement')
          void act(async()=>{await api('beta-appeal',{p_action:item.id,p_statement:statement});setItems(await api('beta-my-safety'));setAppealing(undefined)},'Appeal submitted.')
        }}>
          <label>Tell us why this decision should be reviewed<textarea name="statement" required minLength={10} maxLength={800}/></label>
          <div className="row-actions"><Button size="small" type="submit" disabled={busy}>Submit appeal</Button><Button size="small" variant="ghost" type="button" disabled={busy} onClick={()=>setAppealing(undefined)}>Cancel</Button></div>
        </form>)}
    </article>)}
    <Feedback notice={notice}/>
  </section>
}
