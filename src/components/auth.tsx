'use client'
import Link from 'next/link'
import { useEffect,useState,type FormEvent } from 'react'
import { ArrowRight, Heart, HeartHandshake, KeyRound, Leaf, LoaderCircle, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/browser'
import { demoAccounts,demoPassword } from '@/lib/options'
import { registration } from '@/lib/schema'
import { betaEnabled } from '@/lib/beta'
import { evaluatorOnly } from '@/lib/evaluator'
import { Button } from './ui/button'
import { Feedback,useFeedback } from './feedback'
import { Bloom } from './bloom'
import {Turnstile} from './turnstile'

export type AuthMode='login'|'register'|'forgot-password'|'reset-password'
const accountIcons=[Heart,HeartHandshake,ShieldCheck] as const
const copies={
  login:['Welcome back.','Good to see you again. Sign in to pick up where you left off.','Log in'],
  register:['A little more depth.','Create your account to start meeting people at your own pace.','Create account'],
  'forgot-password':['Reset your password.','Enter your email address and we’ll send a reset link if it’s registered.','Send reset link'],
  'reset-password':['Choose a new password.','Use at least 10 characters.','Save password'],
} as const

type Access={mode:'invite_only'|'waitlist'|'public';siteKey:string|null;google:boolean}
const closed:Access={mode:'invite_only',siteKey:null,google:false}

export function AuthForm({mode,demo,ready,expired,resetDone,recovery=true,access=closed}:{mode:AuthMode;demo:boolean;ready:boolean;expired:boolean;resetDone:boolean;recovery?:boolean;access?:Access}) {
  const [done,setDone]=useState('')
  const [invitation,setInvitation]=useState('')
  const [captcha,setCaptcha]=useState('')
  const [challenge,setChallenge]=useState(0)
  const [waiting,setWaiting]=useState(false)
  const [remember,setRemember]=useState(true)
  const livePublic=betaEnabled&&access.mode==='public'
  useEffect(()=>{
    if(!betaEnabled||mode!=='register')return
    const code=new URLSearchParams(window.location.hash.slice(1)).get('invite')
    if(code?.match(/^[A-Za-z0-9_-]{43}$/)){
      void Promise.resolve().then(()=>setInvitation(code))
      window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search)
    }
  },[mode])
  const {busy,notice,act}=useFeedback()
  const [title,body,action]=copies[mode]
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    const email=String(input.get('email')??'').trim()
    const password=String(input.get('password')??'')
    await act(async()=>{
      if (mode==='register'&&waiting) {
        try {
          await api('beta-waitlist',{email,captcha})
          setDone('Thank you. Your email is on the private waitlist.')
        } finally {setCaptcha('');setChallenge(value=>value+1)}
      } else if (mode==='register') {
        const model=registration.safeParse({email,password,birth_date:input.get('birth_date'),adult:input.has('adult'),privacy:input.has('privacy')})
        if (!model.success) throw new Error(model.error.issues[0]?.message)
        const response=await api<{signedIn:boolean;verificationRequired?:boolean}>('register',betaEnabled?{...model.data,invitation,captcha:captcha||undefined,community:input.has('community')}:model.data)
          .finally(()=>{if(livePublic&&!invitation){setCaptcha('');setChallenge(value=>value+1)}})
        if (response.signedIn) window.location.replace('/onboarding')
        else if (betaEnabled&&!response.verificationRequired) window.location.replace('/login')
        else setDone('Check your email for the confirmation link. Open it in this browser to finish creating your account.')
      } else if (mode==='forgot-password') {
        await api('forgot',{email})
        setDone('If the address has an account, a reset link is on its way. Open it in this browser.')
      } else if (mode==='reset-password') {
        await api('reset',{password})
        window.location.replace('/login?reset=success')
      } else {
        await api('login',{email,password,remember})
        window.location.replace('/home')
      }
    })
  }

  return <section className="auth-card panel">
    <Bloom className="auth-bloom"/>
    <span className="feature-icon">{mode.includes('password')?<KeyRound size={22}/>:<Leaf size={22}/>}</span>
    <h1>{betaEnabled&&mode==='register'&&!livePublic?waiting?'Join the waitlist.':'Join the private beta.':title}</h1><p>{betaEnabled&&mode==='register'&&!livePublic?waiting?'Leave your email to hear when places open.':'Use the private invitation sent to your email address.':body}</p>
    {!ready&&<Feedback notice={{text:'Account access will be available once Supabase is configured.',error:true}}/>}
    {resetDone&&<Feedback notice={{text:'Password updated. Sign in with the new password.',error:false}}/>}
    {expired&&<Feedback notice={{text:'This sign-in or reset link has expired. Request a new link.',error:true}}/>}
    {betaEnabled&&mode==='register'&&access.mode==='waitlist'&&!done&&<Button className="mt-2" type="button" size="small" variant="outline" disabled={busy} onClick={()=>{setWaiting(value=>!value);setCaptcha('')}}>{waiting?'Use an invitation':'Join the waitlist'}</Button>}
    {mode==='forgot-password'&&!recovery?<p className="mt-3">Email recovery is unavailable. Contact the beta organizer for account support.</p>:done?<Feedback notice={{text:done,error:false}}/>:<form className="form-stack" onSubmit={submit}>
      {mode!=='reset-password'&&<label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>}
      {mode!=='forgot-password'&&!waiting&&<label>Password<input name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?undefined:10} maxLength={72} required/></label>}
      {mode==='register'&&!waiting&&<>
        {betaEnabled&&<label>Invitation code<input name="invitation" type="text" autoComplete="off" spellCheck={false} required={!livePublic} value={invitation} onChange={event=>setInvitation(event.target.value.trim())} maxLength={43}/></label>}
        <label>Date of birth<input name="birth_date" type="date" min="1900-01-01" autoComplete="bday" required/><small>Your date of birth stays private. We display your age.</small></label>
        <label className="check-label"><input name="adult" type="checkbox" required/>I declare that I am at least 18 years old.</label>
        <label className="check-label"><input name="privacy" type="checkbox" required/><span>I agree to the <Link href="/terms">Terms</Link> and have read the <Link href="/privacy">Privacy Notice</Link>.</span></label>
      </>}
      {livePublic&&mode==='register'&&!invitation&&<label className="check-label"><input name="community" type="checkbox" required/><span>I agree to the <Link href="/community">Community Guidelines</Link>.</span></label>}
    {access.siteKey&&(waiting||(livePublic&&mode==='register'&&!invitation))&&<Turnstile key={challenge} sitekey={access.siteKey} action={waiting?'waitlist':'signup'} onToken={setCaptcha}/>}
      {mode==='login'&&betaEnabled&&<label className="check-label"><input name="remember" type="checkbox" checked={remember} onChange={event=>setRemember(event.target.checked)}/>Remember me on this device</label>}
      {mode==='login'&&!evaluatorOnly&&recovery&&<Link className="text-link" href="/forgot-password">Forgot password?</Link>}
      <Feedback notice={notice}/><Button type="submit" disabled={busy||!ready||Boolean((waiting||(livePublic&&mode==='register'&&!invitation))&&!captcha)}>{busy&&<LoaderCircle className="loading-icon" size={16} aria-hidden="true"/>}{busy?'Please wait…':waiting?'Join waitlist':action}</Button>
    </form>}
    {betaEnabled&&mode==='login'&&access.google&&<Button type="button" className="mt-3" variant="outline" disabled={busy||!ready} onClick={()=>void act(async()=>{
      const {url}=await api<{url:string}>('beta-google',{remember})
      window.location.assign(url)
    })}>Continue with Google</Button>}
    <div className="auth-links">{mode==='login'?!evaluatorOnly&&<span>New to UNFOLD? <Link href="/register">Create an account</Link></span>:<Link href="/login">Back to log in</Link>}{demo&&<Link href="/demo">Evaluator demo</Link>}</div>
  </section>
}

export function DemoAccess({ready}:{ready:boolean}) {
  const {busy,notice,act}=useFeedback()
  const [selected,setSelected]=useState('')
  const descriptions=[
    'Start here. Discover Kabir and respond to his interest.',
    'Open in a separate browser profile to play the other side.',
    'Review fictional reports in the moderation queue.',
  ]
  function signIn(email:string) {
    setSelected(email)
    void act(async()=>{
      await api('login',{email,password:demoPassword})
      window.location.replace(email===demoAccounts[2].email?'/admin':'/home')
    })
  }
  return <div className="content-wrap demo-page">
    <div className="demo-heading"><Bloom className="demo-bloom"/><span className="eyebrow">EVALUATOR ACCESS</span><h1>Try UNFOLD together.</h1></div>
    <p className="page-intro">Follow one connection from a compatible introduction to a private conversation. Open a separate browser profile or a private window to play both sides.</p>
    {!ready&&<Feedback notice={{text:'Demo sign-in is temporarily unavailable. You can still read the walkthrough below.',error:true}}/>}
    <Feedback notice={notice}/>
    {busy&&<p className="demo-status" role="status">Signing in as {demoAccounts.find(account=>account.email===selected)?.label}…</p>}
    <div className="demo-grid">{demoAccounts.map((account,index)=>{
      const Icon=accountIcons[index]
      return <article className="panel demo-account" key={account.email}>
        <span className="feature-icon"><Icon size={24} aria-hidden="true"/></span>
        <h2>{account.label}</h2>
        <p>{descriptions[index]}</p>
        <Button variant={index===0?'primary':'outline'} disabled={busy||!ready} onClick={()=>signIn(account.email)}>
          Continue as {account.label}{busy&&selected===account.email?<LoaderCircle className="loading-icon" size={16} aria-hidden="true"/>:<ArrowRight size={16} aria-hidden="true"/>}
        </Button>
      </article>
    })}</div>
    <p>These shared accounts and portraits are fictional. Use fictional information in messages and reports.</p>
    <details className="demo-credentials">
      <summary>Manual sign-in credentials</summary>
      <ul>{demoAccounts.map(account=><li key={account.email}>{account.label} <code>{account.email}</code></li>)}</ul>
      <p>Shared password <code>{demoPassword}</code></p>
    </details>
    <section className="panel demo-instructions"><h2>Suggested walkthrough</h2><ol>
      <li>Sign in as Aanya. Open Discover, expand Kabir’s compatibility explanation, and select <strong>Interested</strong>. Kabir has already sent interest. You can also find him under Incoming interest in Connections.</li>
      <li>Sign in as Kabir in a private window. Open Aanya’s journey from Connections. In both sessions, answer the icebreaker and then the scenario.</li>
      <li>Preview your own portrait in both sessions. Agree in one session first and check that your partner’s portrait stays hidden. Agree in the second session to reveal both. You can withdraw permission and continue chatting.</li>
      <li>Send a message, try the simulated Plus plan, or use Meera’s account to review the seeded moderation queue.</li>
    </ol><p className="mt-3">If a previous evaluator has used this journey, ask the candidate to restore it before starting again.</p></section>
  </div>
}
