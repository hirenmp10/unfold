import Link from 'next/link'
import {Button} from '@/components/ui/button'
export default function NotFound() {
  return <main className="content-wrap section-stack" id="main"><h1>Page unavailable.</h1><p>Check the address or return to UNFOLD.</p><div><Button asChild><Link href="/">Back to UNFOLD</Link></Button></div></main>
}
