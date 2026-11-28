'use client'
import Link from 'next/link'
import {Button} from '@/components/ui/button'

export default function ErrorPage({reset}:{reset:()=>void}) {
  return <main className="content-wrap section-stack" id="main"><h1>Something interrupted that.</h1><p>Try loading this page again.</p><div className="row-actions"><Button onClick={reset}>Try again</Button><Button asChild variant="outline"><Link href="/">Home</Link></Button></div></main>
}
