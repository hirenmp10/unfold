'use client'
import {useEffect,useState} from 'react'

export function usePrivateImage(source:string) {
  const [state,setState]=useState<{source:string;attempt:number;failed:boolean}>()
  const current=state?.source===source?state:undefined
  const attempt=current?.attempt??0
  const failed=current?.failed??false

  useEffect(()=>{
    if (!failed) return
    const retry=()=>setState(previous=>previous?.source===source&&previous.failed
      ?{source,attempt:previous.attempt+1,failed:false}:previous)
    const timer=attempt===0&&navigator.onLine?window.setTimeout(retry,750):undefined
    window.addEventListener('online',retry)
    return ()=>{
      window.clearTimeout(timer)
      window.removeEventListener('online',retry)
    }
  },[source,attempt,failed])

  const url=attempt===0?source:`${source}${source.includes('?')?'&':'?'}retry=${attempt}`
  return {url,failed,onError:()=>setState({source,attempt,failed:true})}
}
