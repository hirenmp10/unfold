'use client'
import {useState,type FormEvent} from 'react'
import Image from 'next/image'
import {api,readResponse} from '@/lib/browser'
import {Feedback,useFeedback} from './feedback'
import {Button} from './ui/button'
import {usePrivateImage} from './private-image'

export function BetaBio({initial}:{initial:string}) {
  const [body,setBody]=useState(initial)
  const {act,busy,notice}=useFeedback()
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void act(async()=>{
      const saved=await api<string>('beta-bio',{p_body:body})
      setBody(current=>current===body?saved:current)
    },'Bio saved.')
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

export function BetaGallery({initial}:{initial:string[]}) {
  const [photos,setPhotos]=useState(initial)
  const {act,busy,notice}=useFeedback()
  return <section className="panel form-width">
    <h2>Private gallery</h2>
    <p>Only you can view these photos. Use your primary profile portrait for mutual reveal.</p>
    {photos.length>0&&<div className="beta-gallery">{photos.map((id,index)=><figure key={id}>
      <GalleryImage id={id} index={index}/>
      <Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>void act(async()=>{
        await readResponse(await fetch('/api/gallery/'+id,{method:'DELETE'}))
        setPhotos(previous=>previous.filter(photo=>photo!==id))
      },'Photo removed.')}>Remove photo {index+1}</Button>
    </figure>)}</div>}
    {photos.length<4&&<label className="mt-3">Add a private photo
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{
        const file=event.target.files?.[0]
        event.target.value=''
        if (!file) return
        void act(async()=>{
          if (file.size>4*1024*1024) throw new Error('Choose a photo under 4 MB.')
          const result=await readResponse<{id:string}>(await fetch('/api/gallery',{
            method:'POST',headers:{'Content-Type':file.type},body:file,
          }))
          setPhotos(previous=>[result.id,...previous])
        },'Photo saved privately.')
      }}/>
      <small>Up to four still JPEG, PNG or WebP images, 4 MB each.</small>
    </label>}
    <Feedback notice={notice}/>
  </section>
}

function GalleryImage({id,index}:{id:string;index:number}) {
  const {url,failed,onError}=usePrivateImage('/api/gallery/'+id)
  return failed?<p role="status">Photo unavailable.</p>:
    <Image unoptimized src={url} className="member-photo" alt={'Private gallery photo '+(index+1)}
      width={140} height={140} onError={onError}/>
}
