'use client'
import {useEffect,useRef,useState,type ChangeEvent} from 'react'
import {ImagePlus,RotateCw} from 'lucide-react'
import {readResponse} from '@/lib/browser'
import {Button} from './ui/button'
import {Feedback,useFeedback} from './feedback'

type Crop={zoom:number;rotation:number;horizontal:number;vertical:number}
const centered:Crop={zoom:1,rotation:0,horizontal:50,vertical:50}
const formats=['image/jpeg','image/png','image/webp']
const uploadInterrupted='Upload interrupted. Your edits are ready to retry.'

function renderCrop(canvas:HTMLCanvasElement,image:ImageBitmap,crop:Crop,size:number) {
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('Your browser cannot edit this photo.')
  const rotated=crop.rotation%180!==0
  const width=rotated?image.height:image.width
  const height=rotated?image.width:image.height
  const scale=size/Math.min(width,height)*crop.zoom
  const left=-(width*scale-size)*crop.horizontal/100
  const top=-(height*scale-size)*crop.vertical/100
  ctx.fillStyle='#f7f2ee'
  ctx.fillRect(0,0,size,size)
  ctx.translate(left+width*scale/2,top+height*scale/2)
  ctx.rotate(crop.rotation*Math.PI/180)
  ctx.drawImage(image,-image.width*scale/2,-image.height*scale/2,image.width*scale,image.height*scale)
}

function uploadImage<T>(url:string,image:Blob,progress:(percent:number)=>void,signal:AbortSignal) {
  return new Promise<T>((resolve,reject)=>{
    const upload=new XMLHttpRequest()
    const cancel=()=>upload.abort()
    upload.open('POST',url)
    upload.setRequestHeader('Content-Type',image.type)
    upload.timeout=30000
    upload.upload.onprogress=event=>{
      if(event.lengthComputable)progress(Math.min(99,Math.round(100*event.loaded/event.total)))
    }
    upload.onloadend=()=>signal.removeEventListener('abort',cancel)
    upload.onload=()=>{
      if(upload.status===0||upload.status>=500){reject(new Error(uploadInterrupted));return}
      void readResponse<T>(new Response(upload.responseText,{status:upload.status,headers:{'Content-Type':'application/json'}})).then(resolve,reject)
    }
    upload.onerror=upload.ontimeout=()=>reject(new Error(uploadInterrupted))
    upload.onabort=()=>reject(new Error(signal.aborted?'Upload canceled.':uploadInterrupted))
    if(signal.aborted){reject(new Error('Upload canceled.'));return}
    signal.addEventListener('abort',cancel,{once:true})
    upload.send(image)
  })
}

export function PhotoEditor<T>({endpoint,label,button,onSaved}:{endpoint:string;label:string;button:string;onSaved:(data:T)=>void}) {
  const input=useRef<HTMLInputElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const upload=useRef<AbortController|null>(null)
  const [bitmap,setBitmap]=useState<ImageBitmap|null>(null)
  const [crop,setCrop]=useState(centered)
  const [progress,setProgress]=useState<number>()
  const {busy,notice,act,setNotice}=useFeedback()
  useEffect(()=>()=>bitmap?.close(),[bitmap])
  useEffect(()=>()=>upload.current?.abort(),[])
  useEffect(()=>{
    if(canvas.current&&bitmap)renderCrop(canvas.current,bitmap,crop,320)
  },[bitmap,crop])

  function choose(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0]
    event.target.value=''
    if(!file)return
    void act(async()=>{
      if(!formats.includes(file.type)||file.size>10_000_000)throw new Error('Choose a JPEG, PNG or WebP up to 10 MB.')
      const image=await createImageBitmap(file)
      if(image.width*image.height>16_000_000){image.close();throw new Error('Choose a photo under 16 megapixels.')}
      setCrop(centered)
      setBitmap(image)
    })
  }
  function save() {
    if(!bitmap)return
    void act(async()=>{
      const final=document.createElement('canvas')
      renderCrop(final,bitmap,crop,1024)
      const blob=await new Promise<Blob>((resolve,reject)=>final.toBlob(value=>{
        if(value&&formats.includes(value.type))resolve(value)
        else reject(new Error('This photo could not be compressed.'))
      },'image/jpeg',.85))
      upload.current=new AbortController()
      setProgress(0)
      try {
        const data=await uploadImage<T>(endpoint,blob,setProgress,upload.current.signal)
        onSaved(data)
        setBitmap(null)
      } finally {setProgress(undefined);upload.current=null}
    },'Photo saved privately.')
  }
  function cropValue(key:'zoom'|'horizontal'|'vertical',value:string) {
    setCrop(previous=>({...previous,[key]:Number(value)}))
  }
  return <div className="section-stack photo-edit-controls">
    <input ref={input} type="file" accept={formats.join(',')} hidden aria-label={label} onChange={choose}/>
    {bitmap?<div className="photo-editor">
      <canvas ref={canvas} className="crop-preview" role="img" aria-label="Cropped photo preview"/>
      <div className="form-stack">
        <label>Zoom<input type="range" min={1} max={3} step={.05} value={crop.zoom} disabled={busy} onChange={event=>cropValue('zoom',event.target.value)}/></label>
        <label>Horizontal crop<input type="range" min={0} max={100} value={crop.horizontal} disabled={busy} onChange={event=>cropValue('horizontal',event.target.value)}/></label>
        <label>Vertical crop<input type="range" min={0} max={100} value={crop.vertical} disabled={busy} onChange={event=>cropValue('vertical',event.target.value)}/></label>
        <Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>setCrop(previous=>({...previous,rotation:(previous.rotation+90)%360}))}><RotateCw size={16}/>Rotate 90°</Button>
        {progress!==undefined&&<progress aria-label="Photo upload progress" value={progress} max={100}/>}
        <div className="row-actions">
          <Button type="button" disabled={busy} size="small" onClick={save}>{progress!==undefined?'Uploading…':'Save photo'}</Button>
          <Button type="button" variant="ghost" disabled={busy} size="small" onClick={()=>{setBitmap(null);setNotice(null)}}>Cancel</Button>
        </div>
      </div>
    </div>:<Button type="button" variant="outline" size="small" disabled={busy} onClick={()=>input.current?.click()}><ImagePlus size={17}/>{button}</Button>}
    <Feedback notice={notice}/>
  </div>
}
