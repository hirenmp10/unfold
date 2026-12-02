import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, CalendarHeart, ChevronDown, Coffee, Fingerprint, HeartHandshake, LockKeyhole, MapPin, MessageCircleHeart, ShieldCheck, Sparkles } from 'lucide-react'
import { PublicFooter,PublicHeader } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Bloom } from '@/components/bloom'
import { betaEnabled } from '@/lib/beta'
import { demoEnabled,evaluatorOnly } from '@/lib/evaluator'

const steps=[
  {icon:CalendarHeart,title:'Meet a few people each day',body:'Get up to three recommendations based on the values, lifestyle and intentions you share.', example:'Open a compatibility explanation to see which preferences align.'},
  {icon:MessageCircleHeart,title:'Start with something real',body:'If the interest is mutual, answer a light icebreaker and see how each of you would handle an everyday situation.', example:'Each answer stays private until both people respond.'},
  {icon:LockKeyhole,title:'Share on your own terms',body:'Photos stay private until you both choose to reveal them. You can keep chatting with photos hidden.', example:'Both people can withdraw their photo permission at any time.'},
]
const faqs=[
  ['Who is UNFOLD for?','Adults 18 and over who want to date at a more considered pace. We’re starting with young professionals in Bengaluru.'],
  ['How are recommendations picked?','We match mutual preferences first, then rank by shared values, intentions, lifestyle, communication, interests and availability. The score describes alignment in your answers. It cannot predict how a relationship will turn out.'],
  ['Do I have to share a photo?','No. Photo sharing is optional and requires separate consent from both people after the shared activity. You can withdraw permission or remove your photo.'],
  ['What if I want to stop a conversation?','You can end a connection, report concerning behavior, or block someone from the journey or chat. You can also pause discovery from settings.'],
  ['Does my eLitmus account become a dating profile?','UNFOLD uses a separate, voluntary registration. It does not import candidate profiles or use dating activity in recruitment.'],
]

export default function Landing() {
  return <><PublicHeader/><main id="main">
    <div className="hero-field"><section className="hero site-width">
      <div className="hero-copy">
        <span className="location-label"><MapPin size={14}/> BUILT FOR BENGALURU</span>
        <h1>Dating with<br/><em>more depth.</em></h1>
        <p className="hero-lead">Discover the person, not just the profile.</p>
        <p className="hero-description">A slower way to meet someone. Explore a few people who share what matters to you, and get to know each other at your own pace.</p>
        <div className="hero-actions"><Button asChild><Link href={evaluatorOnly?"/demo":"/register"}>{evaluatorOnly?"Try the demo":betaEnabled?"Use an invitation":"Create an account"}<ArrowRight size={17} aria-hidden="true"/></Link></Button>{demoEnabled&&!evaluatorOnly&&<Button asChild variant="outline"><Link href="/demo">Try the demo</Link></Button>}</div>
        <p className="hero-meta"><ShieldCheck size={17}/> Adults 18+ <span aria-hidden="true">·</span> Free to get started</p>
      </div>
      <div className="hero-art">
      <Bloom className="hero-bloom"/>
      <figure className="hero-figure">
        <Image src="/cafe.webp" alt="Two people smiling across a café table" fill priority sizes="(max-width: 780px) 100vw, 54vw" className="hero-image"/>
        <figcaption className="hero-caption"><span className="caption-icon"><Coffee size={22}/></span><span><small>A FIRST CONVERSATION</small><strong>What does your ideal Sunday look like?</strong></span></figcaption>
      </figure>
      <div className="hero-note"><HeartHandshake size={19} aria-hidden="true"/><span>It starts with mutual interest.</span></div>
      </div>
    </section></div>
    <div className="promise-strip"><div className="site-width promise-items"><span><Sparkles size={19}/> Compatibility-led discovery</span><span><HeartHandshake size={20}/> Interest goes both ways</span><span><Fingerprint size={20}/> Your photos, your choice</span></div></div>
    <section id="how-it-works" className="site-width steps-section scene">
      <div className="section-heading"><span className="eyebrow">HOW IT WORKS</span><h2>Start with what you share.</h2><p>Make space for a conversation before deciding what comes next.</p></div>
      <div className="steps-grid">{steps.map(({icon:Icon,title,body,example},index)=>
        <details className="step-card" name="how-unfold-works" key={title} open={index===0}>
          <summary><span className="feature-icon"><Icon size={24} aria-hidden="true"/></span><h3>{title}</h3><ChevronDown size={17} aria-hidden="true"/></summary>
          <div className="step-detail"><p>{body}</p><p>{example}</p></div>
        </details>
      )}</div>
    </section>
    <section id="safety" className="safety-section"><div className="site-width safety-inner"><div><span className="eyebrow">TRUST &amp; SAFETY</span><h2>Set your own pace.</h2><p>Keep photos private, pause discovery, or leave a connection whenever you need to. Reporting and blocking are free and accessible from the conversation.</p><Button asChild variant="outline"><Link href="/privacy">Read our privacy notice</Link></Button></div><div className="safety-quote"><Bloom className="safety-bloom"/><LockKeyhole size={28}/><p>Photo sharing takes two independent yeses.</p><small>Both people can withdraw permission at any time.</small></div></div></section>
    <section id="pricing" className="site-width content-section scene"><div className="section-heading"><span className="eyebrow">PRICING</span><h2>Make a connection for free.</h2></div><div className="pricing-grid">
      <article className="panel"><h3>Free</h3><p>Daily recommendations, journeys, messaging, and every privacy and safety control.</p><Button asChild><Link href={evaluatorOnly?"/demo":"/register"}>{evaluatorOnly?"Explore evaluator access":betaEnabled?"Join the private beta":"Join for free"}</Link></Button></article>
      <article className="panel"><h3>UNFOLD Plus</h3><p>{betaEnabled?'Complimentary during the private beta. Eligible members can use optional Gemini writing assistance.':'Proposed pricing of ₹199 monthly or ₹499 quarterly for advanced insights and preferences. The evaluator flow is a simulation.'}</p>{demoEnabled&&<Button asChild variant="outline"><Link href="/demo">Explore the demo</Link></Button>}</article>
    </div></section>
    <section className="site-width faq-section scene"><div className="section-heading"><h2>Frequently asked questions</h2></div><div className="faqs">{faqs.filter(([question])=>!betaEnabled||!question.includes('eLitmus')).map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={19}/></summary><p>{a}</p></details>)}</div></section>
  </main><PublicFooter/></>
}
