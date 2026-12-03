import {pushKinds,type PushPreferences} from '@/lib/beta-push'
import {Button} from './ui/button'

const labels={message:'Messages',interest:'Incoming interest',match:'Matches',scenario:'Shared scenarios'}
const time=(value:number|null)=>value===null?'':String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0')
const messages={
  saved:'Notification preferences saved.',
  invalid:'Enter two different times in 24-hour HH:MM format, or clear both fields. Use a valid time zone.',
  unavailable:'Notification preferences could not be saved. Please try again.',
}

export function QuietHoursForm({initial,status}:{initial:PushPreferences;status:unknown}) {
  const key=typeof status==='string'&&Object.hasOwn(messages,status)?status as keyof typeof messages:null
  return <form className="form-stack" method="post" action="/api/notification-preferences">
    <fieldset><legend>Notify me about</legend><div className="option-grid">{pushKinds.map(kind=><label key={kind}><input type="checkbox" name="kind" value={kind} defaultChecked={initial.kinds.includes(kind)}/>{labels[kind]}</label>)}</div></fieldset>
    <div className="two-col">
      <label htmlFor="quiet-hours-start">Quiet hours start<input id="quiet-hours-start" name="start" maxLength={5} autoComplete="off" placeholder="22:00" aria-describedby="quiet-hours-format" defaultValue={time(initial.start)}/></label>
      <label htmlFor="quiet-hours-end">Quiet hours end<input id="quiet-hours-end" name="end" maxLength={5} autoComplete="off" placeholder="08:00" aria-describedby="quiet-hours-format" defaultValue={time(initial.end)}/></label>
    </div>
    <small id="quiet-hours-format">Use 24-hour time. Clear both fields to turn off quiet hours.</small>
    <label>Time zone<input name="zone" maxLength={90} required defaultValue={initial.zone}/><small>Use a time zone name such as Asia/Kolkata.</small></label>
    <Button type="submit" size="small">Save notification preferences</Button>
    {key&&<p className={key==='saved'?'feedback success':'feedback error'} role={key==='saved'?'status':'alert'}>{messages[key]}</p>}
  </form>
}
