import Link from 'next/link'

export function Brand({href='/'}:{href?:string}) {
  return <Link href={href} className="brand" aria-label="UNFOLD home"><svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 15C8.7 15 4 10.5 4 4c6.5 0 12 4.7 12 11Zm0 0c7.3 0 12-4.5 12-11-6.5 0-12 4.7-12 11Zm0 2C8.7 17 4 21.5 4 28c6.5 0 12-4.7 12-11Zm0 0c7.3 0 12 4.5 12 11-6.5 0-12-4.7-12-11Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg><span>unfold<span className="brand-period">.</span></span></Link>
}
