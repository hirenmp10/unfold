'use client'
import { useState,type FormEvent } from 'react'
import { Ticket } from 'lucide-react'
import { api } from '@/lib/browser'
import { Feedback,useFeedback } from './feedback'
import { Button } from './ui/button'

export type BetaAdminData={
  invites:{id:string;email:string;expires_at:string;redeemed_at:string|null;revoked:boolean;expired:boolean}[];
  members:{id:string;name:string|null;suspended:boolean;complimentary:boolean}[];
  ai_used:number;
}

export function BetaAdmin({initial,allowLegacyActions=true,canEmail=false}:{initial:BetaAdminData;allowLegacyActions?:boolean;canEmail?:boolean}) {
  const [data,setData]=useState(initial)
  const [code,setCode]=useState('')
  const [delivery,setDelivery]=useState('')
  const {act,busy,notice}=useFeedback()
  const refresh=async()=>setData(await api<BetaAdminData>('beta-admin'))
  function issue(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const email=fields.get('email')
    setCode('')
    setDelivery('')
    void act(async()=>{
      const result=await api<{code:string;delivered:boolean}>('beta-invite-create',{email,deliver:fields.has('deliver')})
      if(fields.has('deliver'))setDelivery(result.delivered?'Invitation sent by email.':'Email delivery failed. Share the code privately instead.')
      setCode(result.code)
      await refresh()
    })
  }
  return <section className="panel section-stack">
    <div><Ticket aria-hidden="true"/><h2>Beta invitations</h2><p>Deliver each code privately to the bound email address. Codes work once and expire after 48 hours.</p></div>
    <form className="form-stack" onSubmit={issue}>
      <label>Invited email address<input type="email" name="email" required maxLength={254}/></label>
      {canEmail&&<label className="check-label"><input type="checkbox" name="deliver"/>Send the branded invitation to this address</label>}
      <Button type="submit" disabled={busy}>Create invitation</Button>
    </form>
    {delivery&&<p role="status">{delivery}</p>}
    {code&&<div className="prompt-box" role="status"><strong>Copy this code now</strong><p><code>{code}</code></p><p>The code is shown once. Share it privately with the invitee.</p></div>}
    <Feedback notice={notice}/>
    <div><h3>Invitation history</h3>
      {data.invites.length===0&&<p>No invitations yet.</p>}
      {data.invites.map(invite=>{
        const expired=invite.expired
        return <div className="list-row" key={invite.id}>
          <span><strong>{invite.email}</strong><p>{invite.redeemed_at?'Redeemed':invite.revoked?'Revoked':expired?'Expired':'Pending'} · Expires {new Date(invite.expires_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p></span>
          {!invite.revoked&&!invite.redeemed_at&&!expired&&<Button type="button" variant="outline" size="small" disabled={busy}
            onClick={()=>void act(async()=>{await api('beta-invite-revoke',{p_id:invite.id});await refresh()},'Invitation revoked.')}>Revoke</Button>}
        </div>
      })}
    </div>
    <div><h3>Beta members</h3>
      {data.members.length===0&&<p>No member accounts yet.</p>}
      {data.members.map(member=><div className="list-row" key={member.id}>
        <span><strong>{member.name??'Onboarding'}</strong><p>{member.suspended?'Suspended':member.complimentary?'Complimentary Plus':'Standard access'}</p></span>
        <div className="row-actions">
          <Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>void act(async()=>{
            await api('beta-entitlement',{p_member:member.id,p_enabled:!member.complimentary})
            await refresh()
          },'Entitlement updated.')}>{member.complimentary?'Remove Plus':'Grant Plus'}</Button>
          {allowLegacyActions&&<Button type="button" variant={member.suspended?'outline':'danger'} size="small" disabled={busy} onClick={()=>void act(async()=>{
            await api('beta-suspend',{p_member:member.id,p_suspended:!member.suspended})
            await refresh()
          },'Account access updated.')}>{member.suspended?'Restore account':'Suspend account'}</Button>}
        </div>
      </div>)}
    </div>
    <p>Provider requests today (UTC) <strong>{data.ai_used} / 30</strong></p>
  </section>
}
