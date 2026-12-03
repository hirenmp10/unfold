import { z } from 'zod'
import {pushPreferences,pushSubscription} from './beta-push'
import { assistantInput } from './beta-assistant'
import { availability, cities, communications, genders, intentions, interests, prompts, reasons, values } from './options'

export function isAdult(date: string, today = new Date()) {
  if (!z.iso.date().safeParse(date).success || date < '1900-01-01') return false
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(today)
  const year = Number(parts.find(part => part.type === 'year')?.value) - 18
  const month = parts.find(part => part.type === 'month')?.value
  const day = parts.find(part => part.type === 'day')?.value
  return date <= `${year}-${month}-${day}`
}

const email = z.email('Enter a valid email address.').max(254)
const password = z.string().min(10,'Use at least 10 characters in your password.').max(72)
const id = z.uuid()
const numberId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const requiredText = (min: number, max: number) => z.string().trim().min(min).max(max)
const distinct = <T extends z.ZodType>(schema: T, max: number) =>
  z.array(schema).min(1,'Choose at least one option.').max(max).refine(list => new Set(list).size === list.length,'Remove duplicate choices.')

export const registration = z.object({
  email, password, birth_date: z.iso.date().refine(date => isAdult(date),'You must be at least 18 to join.'),
  adult: z.literal(true,{error:'Confirm you are at least 18.'}), privacy: z.literal(true,{error:'Accept the privacy notice to continue.'}),
})

export const profile = z.object({
  name: requiredText(2,40), city: z.enum(cities), gender: z.enum(genders), pronouns: z.string().trim().max(30),
  looking_for: distinct(z.enum(genders),4), min_age: z.number().int().min(18).max(99), max_age: z.number().int().min(18).max(99),
  intention: z.enum(intentions), strict_intention: z.boolean(), interests: distinct(z.enum(interests),6),
  personal_values: distinct(z.enum(values),5), lifestyle: z.number().int().min(1).max(5),
  communication: z.enum(communications), availability: distinct(z.enum(availability),3),
  prompt_kind: z.enum(prompts), prompt: requiredText(10,280),
  discovery:z.boolean().optional(),photo_enabled:z.boolean().optional(),
}).refine(data => data.min_age<=data.max_age,{path:['max_age'],message:'Maximum age must be at least the minimum.'})

export const discoveryModes=['for-you','explore','search','new','reconsider'] as const
export const discoveryInput=z.object({
  p_mode:z.enum(discoveryModes).default('for-you'),
  p_search:z.string().trim().max(40).optional(),
  p_intention:z.enum(intentions).optional(),
  p_before:z.iso.datetime({offset:true}).optional(),
  p_after:id.optional(),
})

export const operations = {
  'beta-assistant': assistantInput,
  'beta-activity':z.object({p_match:id,p_card:z.enum(['this-or-that','would-you-rather','ideal-weekend','first-date','shared-story','guess','conversation','challenge']),p_answer:z.number().int().min(0).max(8).optional()}),
  'beta-push-preferences':pushPreferences,
  'beta-push-key':z.object({}),
  'beta-push-subscribe':pushSubscription,
  'beta-push-unbind':z.object({p_endpoint:z.url().max(600)}),
  'beta-admin-mfa':z.discriminatedUnion('action',[
    z.object({action:z.literal('status')}),
    z.object({action:z.literal('enroll')}),
    z.object({action:z.literal('verify'),factor:id,code:z.string().regex(/^\d{6}$/)}),
  ]),
  'beta-require-admin-mfa':z.object({}),
  'beta-trust-queue':z.object({p_status:z.enum(['open','reviewing','resolved']).optional(),p_kind:z.enum(reasons).optional(),p_before:numberId.optional()}),
  'beta-trust-evidence':z.object({p_report:numberId}),
  'beta-trust-act':z.object({p_report:numberId,p_action:z.enum(['classify','assign','open','reviewing','resolved','warn','restrict','lift_restriction','suspend','restore']),p_reason:requiredText(8,400),p_severity:z.enum(['low','normal','high','urgent']).optional()}),
  'beta-my-safety':z.object({}),
  'beta-appeal':z.object({p_action:numberId,p_statement:requiredText(10,800)}),
  'beta-review-appeal':z.object({p_appeal:numberId,p_approve:z.boolean(),p_reason:requiredText(8,400)}),
  'beta-notices': z.object({}),
  'beta-gallery-list': z.object({}),
  'beta-realtime': z.object({}),
  'beta-unread': z.object({}),
  'beta-discovery':discoveryInput,
  'beta-rank':z.object({consent:z.literal(true)}),
  'beta-undo-pass':z.object({p_target:id}),
  'beta-typing': z.object({p_match:id}),
  'beta-chat-snapshot': z.object({p_match:id}),
  'beta-notice-read': z.object({p_match:id,p_kind:z.enum(['match','scenario'])}),
  'beta-admin': z.object({}),
  'beta-invite-create': z.object({email,deliver:z.boolean().optional()}),
  'beta-google':z.object({remember:z.boolean().default(true)}),
  'beta-waitlist':z.object({email,captcha:z.string().min(1).max(2048)}),
  'beta-feedback':z.object({p_category:z.enum(['Discovery','Journey','Messages','Profile','Accessibility','Reliability','Other']),p_rating:z.number().int().min(1).max(5),p_body:requiredText(10,800)}),
  'beta-feedback-queue':z.object({p_id:numberId.optional()}),
  'beta-invite-revoke': z.object({p_id:id}),
  'beta-suspend': z.object({p_member:id,p_suspended:z.boolean()}),
  'beta-entitlement': z.object({p_member:id,p_enabled:z.boolean()}),
  'beta-bio': z.object({p_body:z.string().trim().max(450).optional()}),
  login: z.object({ email, password, remember:z.boolean().default(true) }),
  register: registration,
  forgot: z.object({ email }),
  reset: z.object({ password }),
  logout: z.object({}),
  'save-profile': profile,
  me: z.object({}),
  discover: z.object({}),
  decide: z.object({ p_target:id, p_decision:z.enum(['interest','pass']) }),
  connections: z.object({}),
  journey: z.object({ p_match:id }),
  progress: z.object({ p_match:id, p_step:z.enum(['icebreaker','scenario','skip','photo','end']), p_value:z.string().max(400).default(''),p_photo_version:id.optional() }),
  messages: z.object({ p_match:id, p_before:numberId.optional() }),
  send: z.object({ p_match:id, p_body:requiredText(1,1500), p_client_id:id.optional() }),
  read: z.object({ p_match:id, p_through:numberId }),
  settings: z.object({ p_discovery:z.boolean().optional(), p_photo:z.boolean().optional(), p_notifications:z.boolean().optional() }),
  block: z.object({ p_target:id, p_enabled:z.boolean() }),
  blocks: z.object({}),
  report: z.object({ p_target:id, p_reason:z.enum(reasons), p_notes:z.string().trim().max(500), p_message:numberId.optional() }),
  plan: z.object({ p_plan:z.enum(['monthly','quarterly']).nullable() }),
  admin: z.object({}),
  moderate: z.object({ p_report:numberId, p_action:z.enum(['open','reviewing','resolved','suspend','restore']) }),
  export: z.object({}),
  delete: z.object({ confirm:z.literal('DELETE') }),
} satisfies Record<string,z.ZodType>

export type Operation = keyof typeof operations
export type ProfileInput = z.input<typeof profile>
