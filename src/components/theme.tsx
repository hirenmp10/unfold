'use client'
import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Button } from './ui/button'

const eventName='unfold-theme'
function subscribe(callback:()=>void) {
  window.addEventListener(eventName,callback)
  return ()=>window.removeEventListener(eventName,callback)
}
export function ThemeButton() {
  const dark=useSyncExternalStore(subscribe,()=>document.documentElement.dataset.theme==='dark',()=>false)
  function toggle() {
    const theme=dark?'light':'dark'
    document.documentElement.dataset.theme=theme
    try { localStorage.setItem('unfold-theme',theme) } catch {}
    window.dispatchEvent(new Event(eventName))
  }
  return <Button type="button" size="small" variant="ghost" className="icon-button theme-button" aria-label={dark?'Use light theme':'Use dark theme'} onClick={toggle}>{dark?<Sun size={18}/>:<Moon size={17}/>}</Button>
}
