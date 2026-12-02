'use client'
import {useEffect,useState,type FormEvent} from 'react'
import Image from 'next/image'
import {api,readResponse} from '@/lib/browser'
import {Feedback,useFeedback} from './feedback'
import {Button} from './ui/button'
import {usePrivateImage} from './private-image'
import {PhotoEditor} from './photo-editor'

export function BetaBio({initial}:{initial:string}) {
  const [saved,setSaved]=useState(initial)
  const [draft,setDraft]=useState<string|null>(null)
  const [confirmRemove,setConfirmRemove]=useState(false)
  const {act,busy,notice}=useFeedback()
  const dirty=draft!==null&&draft!==saved
  useEffect(()=>{
    if(!dirty)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!draft?.trim())return
    void act(async()=>{
      const body=await api<string>('beta-bio',{p_body:draft})
      setSaved(body)
      setDraft(null)
    },'Private bio saved.')
  }
  return <section className="panel form-width section-stack">
    <header><h2>Personal bio</h2><p>Keep a draft here. Your profile prompt is the part other eligible members can see.</p></header>
    {draft===null?<>
      {saved&&<div className="prompt-box"><small>Saved privately</small><p className="preserve-lines">{saved}</p></div>}
      <div className="row-actions">
        <Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>setDraft(saved)}>{saved?'Edit bio':'Add bio'}</Button>
        {saved&&<Button type="button" size="small" variant="ghost" disabled={busy} onClick={()=>setConfirmRemove(true)}>Remove bio</Button>}
      </div>
    </>:<form className="form-stack" onSubmit={save}>
      <label>Private bio<textarea value={draft} onChange={event=>setDraft(event.target.value)} disabled={busy} maxLength={450} required/></label>
      {dirty&&<small role="status">Unsaved changes</small>}
      <div className="row-actions">
        <Button type="submit" size="small" disabled={busy||!dirty||!draft.trim()}>Save bio</Button>
        <Button variant="ghost" type="button" size="small" disabled={busy} onClick={()=>setDraft(null)}>Cancel</Button>
      </div>
    </form>}
    {confirmRemove&&<div className="form-stack"><p>Remove this private draft?</p><div className="row-actions">
      <Button type="button" size="small" variant="danger" disabled={busy} onClick={()=>void act(async()=>{
        setSaved(await api<string>('beta-bio',{p_body:''}))
        setDraft(null);setConfirmRemove(false)
      },'Private bio removed.')}>Confirm removal</Button>
      <Button type="button" size="small" variant="outline" disabled={busy} onClick={()=>setConfirmRemove(false)}>Keep bio</Button>
    </div></div>}
    <Feedback notice={notice}/>
  </section>
}

export function BetaGallery({initial}:{initial:string[]}) {
  const [photos,setPhotos]=useState(initial)
  const {act,busy,notice}=useFeedback()
  return <section className="panel form-width section-stack">
    <header><h2>Private gallery</h2><p>Only you can view these photos. Your primary profile portrait is the photo you can choose to reveal.</p></header>
    {photos.length>0&&<div className="beta-gallery">{photos.map((id,index)=><figure key={id}>
      <GalleryImage id={id} index={index}/>
      <Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>void act(async()=>{
        await readResponse(await fetch('/api/gallery/'+id,{method:'DELETE'}))
        setPhotos(previous=>previous.filter(photo=>photo!==id))
      },'Photo removed.')}>Remove photo {index+1}</Button>
    </figure>)}</div>}
    {photos.length<4&&<PhotoEditor<{id:string}> endpoint="/api/gallery" label="Add a private photo" button="Add gallery photo" onSaved={({id})=>setPhotos(previous=>[id,...previous])}/>}
    <small>{photos.length} of 4 gallery slots used.</small>
    <Feedback notice={notice}/>
  </section>
}

function GalleryImage({id,index}:{id:string;index:number}) {
  const {url,failed,onError}=usePrivateImage('/api/gallery/'+id)
  return failed?<p role="status">Photo unavailable.</p>:
    <Image unoptimized src={url} className="member-photo" alt={'Private gallery photo '+(index+1)}
      width={140} height={140} onError={onError}/>
}
