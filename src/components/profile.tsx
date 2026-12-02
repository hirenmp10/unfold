'use client'
import {usePrivateImage} from './private-image'
import {PhotoEditor} from './photo-editor'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect,useState,type ChangeEvent,type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { api,readResponse } from '@/lib/browser'
import { betaEnabled } from '@/lib/beta'
import type { Member } from '@/lib/model'
import { availability,cities,communications,genders,intentions,interests,prompts,values } from '@/lib/options'
import { profile,type ProfileInput } from '@/lib/schema'
import { Button } from './ui/button'
import { Feedback,useFeedback } from './feedback'
import { PageHeading } from './shell'

type Draft=Omit<ProfileInput,'gender'> & {gender:ProfileInput['gender']|''; discovery:boolean; photo_enabled:boolean}
const titles=['About you','Dating preferences','What matters to you','Life and communication','A conversation starter','Photo and privacy','Review your profile']

function starting(member:Member):Draft {
  return {name:member.name,gender:member.gender||'',city:member.city,pronouns:member.pronouns,prompt:member.prompt,prompt_kind:member.prompt_kind,
    discovery:member.discovery,photo_enabled:member.photo_enabled,
    looking_for:[],min_age:18,max_age:45,intention:intentions[0],strict_intention:false,interests:[],personal_values:[],
    lifestyle:3,communication:communications[0],availability:[],...member.preferences}
}

function Choices<T extends string>({title,options,selected,update,max}:{title:string;options:readonly T[];selected:T[];update:(items:T[])=>void;max:number}) {
  return <fieldset><legend>{title}</legend><div className="option-grid">{options.map(option=><label key={option}><input type="checkbox" checked={selected.includes(option)} disabled={!selected.includes(option)&&selected.length>=max}
    onChange={event=>update(event.target.checked?[...selected,option]:selected.filter(item=>item!==option))}/>{option}</label>)}</div><small>Choose up to {max}.</small></fieldset>
}

export function Photo({person,match,version,nonce=0,alt,size=140,onReady}:{
  person:string;match?:string;version?:string;nonce?:number;alt:string;size?:number;onReady?:()=>void
}) {
  const query=new URLSearchParams({v:String(nonce)})
  if (match) query.set('match',match)
  if (version) query.set('version',version)
  const source=`/api/photo/${person}?${query}`
  const {url,failed,onError}=usePrivateImage(source)
  return failed?<p role="status">Photo unavailable. Refresh to try again.</p>:
    <Image unoptimized className="member-photo" src={url} width={size} height={size} alt={alt}
      onLoad={onReady} onError={onError}/>
}

function PhotoPicker({member,hasPhoto,setHasPhoto}:{member:Member;hasPhoto:boolean;setHasPhoto:(value:boolean)=>void}) {
  const [nonce,setNonce]=useState(0)
  const {busy,notice,act}=useFeedback()
  function upload(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0]
    event.target.value=''
    if (!file) return
    void act(async()=>{
      if (file.size>4*1024*1024) throw new Error('Choose a photo under 4 MB.')
      const response=await fetch('/api/photo',{method:'POST',headers:{'Content-Type':file.type},body:file})
      await readResponse(response)
      setHasPhoto(true)
      setNonce(old=>old+1)
    },'Photo saved privately.')
  }
  function remove() {
    void act(async()=>{
      const response=await fetch('/api/photo',{method:'DELETE'})
      await readResponse(response)
      setHasPhoto(false)
    },'Photo removed. Any old sharing permission has expired.')
  }
  return <div className="photo-picker">
    {hasPhoto&&<Photo person={member.id} nonce={nonce} alt="Your private profile photo"/>}
    {member.is_demo?<p>Shared evaluator portraits are supplied with the demo.</p>:<>
    {betaEnabled?<>
      <PhotoEditor endpoint="/api/photo" label="Private profile photo" button={hasPhoto?'Change photo':'Add photo'} onSaved={()=>{setHasPhoto(true);setNonce(old=>old+1)}}/>
      <small>A photo is optional. Replacing it resets its sharing permission.</small>
    </>:
    <label>Private profile photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={upload}/><small>Optional. Choose a still JPEG, PNG or WebP up to 4 MB. Replacing a photo resets its sharing permission.</small></label>}
    {hasPhoto&&<Button variant="outline" size="small" type="button" onClick={remove} disabled={busy}>Remove photo</Button>}</>}<Feedback notice={notice}/>
  </div>
}

export function ProfileEditor({member,editing}:{member:Member;editing:boolean}) {
  const storageKey=`unfold-onboarding-${member.id}`
  const router=useRouter()
  const [step,setStep]=useState(0)
  const [draft,setDraft]=useState(()=>starting(member))
  const [hasPhoto,setHasPhoto]=useState(member.has_photo)
  const {busy,notice,act,setNotice}=useFeedback()
  useEffect(()=>{
    if (editing) return
    const frame=requestAnimationFrame(()=>{
      try {
        const saved=sessionStorage.getItem(storageKey)
        if (saved) {
          const parsed=JSON.parse(saved) as {draft:Draft;step:number}
          setDraft(parsed.draft)
          setStep(Math.max(0,Math.min(titles.length-1,parsed.step)))
        }
      } catch {}
    })
    return ()=>cancelAnimationFrame(frame)
  },[editing,storageKey])

  function store(next:Draft,page=step) {
    if (!editing) {
      try { sessionStorage.setItem(storageKey,JSON.stringify({draft:next,step:page})) } catch {}
    }
  }
  function set<K extends keyof Draft>(key:K,value:Draft[K]) {
    const next={...draft,[key]:value}
    setDraft(next)
    store(next)
  }
  function go(page:number) { setStep(page);store(draft,page);setNotice(null) }
  function next() {
    const issue=step===0&&(draft.name.trim().length<2||!draft.gender) ? 'Enter a display name and choose a gender option.' :
      step===1&&(!draft.looking_for.length||draft.min_age<18||draft.max_age>99||draft.min_age>draft.max_age) ? 'Choose who you want to meet and enter a valid age range.' :
      step===2&&(!draft.interests.length||!draft.personal_values.length) ? 'Choose at least one interest and one value.' :
      step===3&&!draft.availability.length ? 'Choose at least one time that works for you.' :
      step===4&&draft.prompt.trim().length<10 ? 'Write a prompt response of at least 10 characters.' : null
    if (issue) setNotice({text:issue,error:true})
    else go(step+1)
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing&&step<titles.length-1) {next();return}
    void act(async()=>{
      const result=profile.safeParse(draft)
      if (!result.success) throw new Error(result.error.issues[0]?.message)
      await api('save-profile',result.data)
      if (!editing) {
        try { sessionStorage.removeItem(storageKey) } catch {}
        router.replace('/home')
      } else router.refresh()
    },editing?'Profile updated.':undefined)
  }

  const sections=[
    <div className="form-stack" key="basic">
      <label>Display name<input value={draft.name} maxLength={40} onChange={event=>set('name',event.target.value)} autoComplete="nickname"/></label>
      <div className="form-grid"><label>Gender<select value={draft.gender} onChange={event=>set('gender',event.target.value as Draft['gender'])}><option value="">Choose an option</option>{genders.map(option=><option key={option}>{option}</option>)}</select></label>
        <label>Pronouns (optional)<input maxLength={30} value={draft.pronouns} onChange={event=>set('pronouns',event.target.value)}/></label></div>
      <label>City<select value={draft.city} onChange={event=>set('city',event.target.value as Draft['city'])}>{cities.map(option=><option key={option}>{option}</option>)}</select></label>
      <small>Your age comes from the date of birth you declared when creating your account. Your full date stays private.</small>
    </div>,
    <div className="form-stack" key="preferences">
      <Choices title="Who would you like to meet?" options={genders} selected={draft.looking_for} update={items=>set('looking_for',items)} max={4}/>
      <div className="form-grid"><label>Minimum age<input type="number" min={18} max={99} value={draft.min_age||''} onChange={event=>set('min_age',Number(event.target.value))}/></label><label>Maximum age<input type="number" min={18} max={99} value={draft.max_age||''} onChange={event=>set('max_age',Number(event.target.value))}/></label></div>
      <label>Relationship intention<select value={draft.intention} onChange={event=>set('intention',event.target.value as Draft['intention'])}>{intentions.map(option=><option key={option}>{option}</option>)}</select></label>
      <label className="check-label"><input type="checkbox" checked={draft.strict_intention} onChange={event=>set('strict_intention',event.target.checked)}/>Only recommend people with the same intention.</label>
      <small>Who you’re looking for stays private. Recommendations are limited to your city.</small>
    </div>,
    <div className="form-stack" key="interests">
      <Choices title="Interests" options={interests} selected={draft.interests} update={items=>set('interests',items)} max={6}/>
      <Choices title="Personal values" options={values} selected={draft.personal_values} update={items=>set('personal_values',items)} max={5}/>
    </div>,
    <div className="form-stack" key="lifestyle">
      <label>Weekend pace<select value={draft.lifestyle} onChange={event=>set('lifestyle',Number(event.target.value))}>
        <option value="1">Usually quiet and at home</option><option value="2">Mostly quiet</option><option value="3">A balance of both</option><option value="4">Usually out and about</option><option value="5">Plan something active most weekends</option>
      </select></label>
      <label>Communication preference<select value={draft.communication} onChange={event=>set('communication',event.target.value as Draft['communication'])}>{communications.map(option=><option key={option}>{option}</option>)}</select></label>
      <Choices title="Usual availability" options={availability} selected={draft.availability} update={items=>set('availability',items)} max={3}/>
    </div>,
    <div className="form-stack" key="prompt">
      <label>Pick a prompt<select value={draft.prompt_kind} onChange={event=>set('prompt_kind',event.target.value as Draft['prompt_kind'])}>{prompts.map(option=><option key={option}>{option}</option>)}</select></label>
      <label>Your answer<textarea maxLength={280} value={draft.prompt} onChange={event=>set('prompt',event.target.value)}/><small>{draft.prompt.length} / 280</small></label>
    </div>,
    <div className="form-stack" key="privacy">
      <p><LockKeyhole size={16} className="inline"/> Both people choose separately after completing the shared scenario. You can change your mind.</p>
      <PhotoPicker member={member} hasPhoto={hasPhoto} setHasPhoto={setHasPhoto}/>
      <label className="check-label"><input type="checkbox" checked={draft.photo_enabled} onChange={event=>set('photo_enabled',event.target.checked)}/>Allow me to opt in to photo sharing from a journey.</label>
      <label className="check-label"><input type="checkbox" checked={draft.discovery} onChange={event=>set('discovery',event.target.checked)}/>Show my profile in compatible recommendations.</label>
      <Link href="/privacy" className="text-link">Privacy notice</Link>
    </div>,
    <div className="form-stack" key="review"><p><strong>{draft.name}</strong> · {draft.city} {draft.pronouns&&`· ${draft.pronouns}`}</p><p>{draft.intention}</p><p>{draft.prompt_kind} · {draft.prompt}</p><p>Interests: {draft.interests.join(', ')}</p><p>Values: {draft.personal_values.join(', ')}</p><p>Discovery {draft.discovery?'enabled':'paused'}. Photo participation {draft.photo_enabled?'available':'disabled'}.</p></div>,
  ]
  return <div className="form-width">
    <PageHeading title={editing?'Your profile.':'Tell us about yourself.'}>{editing?'A few details help people get to know you. Changes apply to future discovery.':'We use your answers to recommend people you might enjoy meeting.'}</PageHeading>
    {!editing&&<div className="wizard-progress"><span>Step {step+1} of {titles.length} · {titles[step]}</span><progress max={titles.length} value={step+1} aria-label="Profile setup progress"/></div>}
    <form className="section-stack" onSubmit={submit}>
      {editing?sections.slice(0,-1).map((section,index)=><section className="panel" key={section.key}><h2>{titles[index]}</h2>{section}</section>):
        <section className="panel"><h2>{titles[step]}</h2>{sections[step]}</section>}
      <Feedback notice={notice}/>
      <div className="wizard-actions">{!editing&&step>0?<Button type="button" variant="outline" onClick={()=>go(step-1)}>Back</Button>:<span/>}
        <Button type="submit" disabled={busy}>{busy?'Saving…':editing?'Save profile':step===titles.length-1?'Finish setup':'Continue'}</Button>
      </div>
    </form>
  </div>
}
