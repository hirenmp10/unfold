'use client'
import { useRef,useState } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { errorText } from '@/lib/browser'

export function useFeedback() {
  const [busy,setBusy]=useState(false)
  const running=useRef(false)
  const [notice,setNotice]=useState<{text:string;error:boolean}|null>(null)
  async function act(run:()=>Promise<void>,success?:string) {
    if (running.current) return
    running.current=true
    setBusy(true)
    setNotice(null)
    try {
      await run()
      if (success) setNotice({text:success,error:false})
    } catch(error) { setNotice({text:errorText(error),error:true}) }
    finally { running.current=false;setBusy(false) }
  }
  return {busy,notice,act,setNotice}
}
export function Feedback({notice}:{notice:{text:string;error:boolean}|null}) {
  if (!notice) return null
  const Icon=notice.error?CircleAlert:CircleCheck
  return <p className={notice.error?'feedback error':'feedback success'} role={notice.error?'alert':'status'}><Icon size={18}/>{notice.text}</p>
}
