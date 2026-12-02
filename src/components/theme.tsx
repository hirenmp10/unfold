'use client'
import { useSyncExternalStore } from 'react'
import { Contrast,Moon,Sun } from 'lucide-react'
import { betaEnabled } from '@/lib/beta'
import { Button } from './ui/button'

const eventName='unfold-theme'
function subscribe(callback:()=>void) {
  window.addEventListener(eventName,callback)
  return ()=>window.removeEventListener(eventName,callback)
}
const currentTheme=()=>document.documentElement.dataset.theme
export function ThemeButton() {
  const theme=useSyncExternalStore(subscribe,currentTheme,()=>undefined)
  const next=theme==='dark'?(betaEnabled?'monochrome':'light'):theme==='monochrome'?'light':'dark'
  function toggle() {
    document.documentElement.dataset.theme=next
    try { localStorage.setItem('unfold-theme',next) } catch {}
    window.dispatchEvent(new Event(eventName))
  }
  return <Button type="button" size="small" variant="ghost" className="icon-button theme-button" aria-label={'Use '+next+' theme'} onClick={toggle}>
    {next==='light'?<Sun size={18}/>:next==='monochrome'?<Contrast size={17}/>:<Moon size={17}/>}
  </Button>
}
