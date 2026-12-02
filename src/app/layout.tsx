import type { Metadata,Viewport } from 'next'
import '@fontsource-variable/manrope'
import '@fontsource/fraunces/400.css'
import '@fontsource/fraunces/400-italic.css'
import './globals.css'
import './presentation.css'

export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover'}

export const metadata:Metadata={
  title:{default:'UNFOLD | Dating with more depth',template:'%s | UNFOLD'},
  description:'Discover the person, not just the profile. A slower way for young professionals in Bengaluru to meet.',
}
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning><body>
    <script dangerouslySetInnerHTML={{__html:"try { document.documentElement.dataset.theme = localStorage.getItem('unfold-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch {}"}}/>
    <a className="skip-link" href="#main">Skip to content</a>{children}
  </body></html>
}
