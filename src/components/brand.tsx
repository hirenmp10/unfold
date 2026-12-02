import Link from 'next/link'
import { ThemeButton } from './theme'
import { Button } from './ui/button'
import { Brand } from './wordmark'
import { Bloom } from './bloom'

import { betaEnabled } from '@/lib/beta'
import { demoEnabled,evaluatorOnly } from '@/lib/evaluator'

export function PublicHeader() {
  return <header className="public-header"><div className="site-width header-row">
    <Brand/>
    <nav aria-label="Main navigation" className="public-nav"><Link href="/#how-it-works">How it works</Link><Link href="/#safety">Safety</Link><Link href="/#pricing">Pricing</Link></nav>
    <div className="header-actions"><ThemeButton/><Link className="login-link" href="/login">Log in</Link><Button asChild size="small"><Link href={evaluatorOnly?"/demo":"/register"}>{evaluatorOnly?"Evaluator demo":betaEnabled?"Join beta":"Join UNFOLD"}</Link></Button></div>
  </div></header>
}

export function PublicFooter() {
  return <footer className="public-footer"><Bloom className="footer-bloom"/><div className="site-width footer-row"><div><Brand/><p>Discover the person, not just the profile.</p></div><nav aria-label="Footer"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/support">Support</Link>{betaEnabled&&<Link href="/install">Install</Link>}{demoEnabled&&<Link href="/demo">Evaluator demo</Link>}</nav></div></footer>
}
