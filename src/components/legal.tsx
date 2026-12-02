import Link from 'next/link'
import { evaluatorOnly } from '@/lib/evaluator'

export function Legal({kind}:{kind:'privacy'|'terms'|'support'}) {
  const contact=process.env.SUPPORT_EMAIL
  if (kind==='support') return <article className="content-wrap legal-copy">
    <h1>Help and support.</h1>
    <p>For harassment, impersonation, suspected underage accounts, spam or other concerns, use Safety options on the relevant profile or conversation. You can also block a user immediately.</p>
    {evaluatorOnly ? <>
      <h2>Evaluator access</h2>
      <p>Use <Link href="/demo">Evaluator demo</Link> to sign in as Aanya, Kabir or Meera. The shared accounts use fixed credentials. Open a separate browser profile or private window for the second member.</p>
      <p>If the shared journey has already been used or blocked, ask the assignment candidate to restore it.</p>
    </> : <>
      <h2>Account and privacy help</h2>
      <p><Link href="/forgot-password">Reset your password</Link> or visit <Link href="/settings">Settings</Link> to download your information, withdraw optional photo permissions or delete your account.</p>
    </>}
    {contact ? <p>Email <a href={`mailto:${contact}`}>{contact}</a> for support and privacy requests.</p> : !evaluatorOnly &&
      <p>A public support address is currently unavailable.</p>}
  </article>
  if(kind==='terms') return <article className="content-wrap legal-copy">
    <span className="eyebrow">EVALUATION DRAFT</span><h1>Terms of service.</h1>
    <h2>Who can join</h2><p>You must be at least 18 and provide truthful information. Your age is based on your declaration. The dating service is separate from eLitmus recruitment.</p>
    <h2>Respect and consent</h2><p>Only upload an image you have the right to share. Harassment, impersonation, sexual exploitation, spam and sharing someone else’s private information are prohibited. Anyone can end a connection, withdraw photo consent or block another member.</p>
    <h2>Moderation</h2><p>Reports can lead to restricted access or suspension. Use <Link href="/support">Support</Link> for privacy questions and account concerns.</p>
    <h2>Pricing</h2><p>The current Plus plan is a simulation. Pricing shown is proposed and no billing information is collected.</p>
  </article>
  return <article className="content-wrap legal-copy">
    <span className="eyebrow">EVALUATION DRAFT</span><h1>Privacy notice.</h1>
    <h2>What we collect</h2><p>We collect account credentials through Supabase Auth, your declared date of birth, a broad city, and the profile and dating preferences you choose to enter. Optional data includes a private photo, pronouns, and consent to photo sharing. We also store journey responses, messages, safety reports and limited product events.</p>
    <h2>What other people can see</h2><p>Eligible members may see your display name, age, city, pronouns, prompt, interests and intentions. Your complete birth date and dating preferences stay private. Responses in a journey appear after both people answer. Photos become available to a connection only after separate agreement from both people.</p>
    <h2>How we use and store data</h2><p>We use the information to operate matching, messaging, safety and access controls. Reports can include the text of a reported message and related context. We use aggregate activity to assess the product. The evaluator environment uses fictional identities in a separate cohort. Recruitment records are outside the service.</p>
    <h2>Your choices</h2><p>In <Link href="/settings">Settings</Link>, you can pause discovery, withdraw existing photo permissions, export your own data, block members or delete your account. Account deletion removes active records and photos. Reduced moderation records and infrastructure backups may be retained under the operator’s retention policy.</p>
    <h2>Questions or requests</h2><p>See <Link href="/support">Support</Link> for contact details.</p>
  </article>
}
