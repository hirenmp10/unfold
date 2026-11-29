'use client'
import Link from 'next/link'
import { useState,type FormEvent } from 'react'
import { KeyRound, Leaf } from 'lucide-react'
import { api } from '@/lib/browser'
import { demoAccounts,demoPassword } from '@/lib/options'
import { registration } from '@/lib/schema'
import { evaluatorOnly } from '@/lib/evaluator'
import { Button } from './ui/button'
import { Feedback,useFeedback } from './feedback'

export type AuthMode='login'|'register'|'forgot-password'|'reset-password'
const copies={
  login:['Welcome back.','Good to see you again. Sign in to pick up where you left off.','Log in'],
  register:['A little more depth.','Create your account to start meeting people at your own pace.','Create account'],
  'forgot-password':['Reset your password.','Enter your email address and we’ll send a reset link if it’s registered.','Send reset link'],
  'reset-password':['Choose a new password.','Use at least 10 characters.','Save password'],
} as const

export function AuthForm({mode,demo,ready,expired,resetDone}:{mode:AuthMode;demo:boolean;ready:boolean;expired:boolean;resetDone:boolean}) {
  const [done,setDone]=useState('')
  const {busy,notice,act}=useFeedback()
  const [title,body,action]=copies[mode]
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    const email=String(input.get('email')??'').trim()
    const password=String(input.get('password')??'')
    await act(async()=>{
      if (mode==='register') {
        const model=registration.safeParse({email,password,birth_date:input.get('birth_date'),adult:input.has('adult'),privacy:input.has('privacy')})
        if (!model.success) throw new Error(model.error.issues[0]?.message)
        const response=await api<{signedIn:boolean}>('register',model.data)
        if (response.signedIn) window.location.replace('/onboarding')
        else setDone('Check your email for the confirmation link. Open it in this browser to finish creating your account.')
      } else if (mode==='forgot-password') {
        await api('forgot',{email})
        setDone('If the address has an account, a reset link is on its way. Open it in this browser.')
      } else if (mode==='reset-password') {
        await api('reset',{password})
        window.location.replace('/login?reset=success')
      } else {
        await api('login',{email,password})
        window.location.replace('/home')
      }
    })
  }

  return <section className="auth-card panel">
    <span className="feature-icon">{mode.includes('password')?<KeyRound size={22}/>:<Leaf size={22}/>}</span>
    <h1>{title}</h1><p>{body}</p>
    {!ready&&<Feedback notice={{text:'Account access will be available once Supabase is configured.',error:true}}/>}
    {resetDone&&<Feedback notice={{text:'Password updated. Sign in with the new password.',error:false}}/>}
    {expired&&<Feedback notice={{text:'This sign-in or reset link has expired. Request a new link.',error:true}}/>}
    {done?<Feedback notice={{text:done,error:false}}/>:<form className="form-stack" onSubmit={submit}>
      {mode!=='reset-password'&&<label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>}
      {mode!=='forgot-password'&&<label>Password<input name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?undefined:10} maxLength={72} required/></label>}
      {mode==='register'&&<>
        <label>Date of birth<input name="birth_date" type="date" min="1900-01-01" autoComplete="bday" required/><small>Your date of birth stays private. We display your age.</small></label>
        <label className="check-label"><input name="adult" type="checkbox" required/>I declare that I am at least 18 years old.</label>
        <label className="check-label"><input name="privacy" type="checkbox" required/><span>I agree to the <Link href="/terms">Terms</Link> and have read the <Link href="/privacy">Privacy Notice</Link>.</span></label>
      </>}
      {mode==='login'&&!evaluatorOnly&&<Link className="text-link" href="/forgot-password">Forgot password?</Link>}
      <Feedback notice={notice}/><Button type="submit" disabled={busy||!ready}>{busy?'Please wait…':action}</Button>
    </form>}
    <div className="auth-links">{mode==='login'?!evaluatorOnly&&<span>New to UNFOLD? <Link href="/register">Create an account</Link></span>:<Link href="/login">Back to log in</Link>}{demo&&<Link href="/demo">Evaluator demo</Link>}</div>
  </section>
}

export function DemoAccess({ready}:{ready:boolean}) {
  const {busy,notice,act}=useFeedback()
  function signIn(email:string) {
    void act(async()=>{await api('login',{email,password:demoPassword});window.location.replace(email===demoAccounts[2].email?'/admin':'/home')})
  }
  return <div className="content-wrap demo-page">
    <span className="eyebrow">EVALUATOR ACCESS</span><h1>Try UNFOLD together.</h1>
    <p className="page-intro">Open a private browser window for the second member. The starting profiles and portraits are fictional. These accounts are shared, so use fictional information in messages and reports.</p>
    {!ready&&<Feedback notice={{text:'Set up Supabase and seed the evaluator accounts to use this demo.',error:true}}/>}
    <div className="demo-grid">{demoAccounts.map(account=><article className="panel" key={account.email}><span className="eyebrow">{account.role}</span><h2>{account.label}</h2><p className="account-email">{account.email}</p><Button variant="outline" disabled={busy||!ready} onClick={()=>signIn(account.email)}>Continue as {account.label}</Button></article>)}</div>
    <p>Shared demo password <code>{demoPassword}</code></p><Feedback notice={notice}/>
    <section className="panel demo-instructions"><h2>Suggested walkthrough</h2><ol>
      <li>Sign in as Aanya. Open Discover, expand Kabir’s compatibility explanation, and select <strong>Interested</strong>. Kabir has already sent interest. You can also find him under Incoming interest in Connections.</li>
      <li>Sign in as Kabir in a private window. Open Aanya’s journey from Connections. In both sessions, answer the icebreaker and then the scenario.</li>
      <li>Preview your own portrait in both sessions. Agree in one session first and check that your partner’s portrait stays hidden. Agree in the second session to reveal both. You can withdraw permission and continue chatting.</li>
      <li>Send a message, try the simulated Plus plan, or use Meera’s account to review the seeded moderation queue.</li>
    </ol><p className="mt-3">If a previous evaluator has used this journey, ask the candidate to restore it before starting again.</p></section>
  </div>
}
