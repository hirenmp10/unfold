import {z} from 'zod'
import {cities,interests} from './options'

export const themes=['Weekend rituals','Shared hobbies','Small joys','Favourite books'] as const
export const tones=['Warm','Playful','Direct'] as const
export const budgets=['Free','Under ₹500','₹500–₹1,500'] as const
export const assistantInput=z.discriminatedUnion('tool',[
  z.object({tool:z.literal('muse'),topic:z.enum(interests),tone:z.enum(tones),useProvider:z.boolean()}),
  z.object({tool:z.literal('connect'),recommendation:z.uuid(),useProvider:z.boolean()}),
  z.object({tool:z.literal('spark'),theme:z.enum(themes),useProvider:z.boolean()}),
  z.object({tool:z.literal('moments'),city:z.enum(cities),budget:z.enum(budgets),topic:z.enum(interests),useProvider:z.boolean()}),
])
export type AssistantInput=z.infer<typeof assistantInput>
export type AssistantResult={source:'gemini'|'rules';suggestions:string[]}

export const activityIdeas:Record<(typeof interests)[number],string>={
  'Coffee walks':'Take a public landmark walk and, if the budget allows, choose a café together.',
  Reading:'Bring a short book passage to discuss at a public library or bookshop.',
  'Live music':'Look for a free or low-cost public music event and confirm its schedule together.',
  Cooking:'Browse a public market and pick a recipe you would each like to try later.',
  Hiking:'Choose a short, popular walking route in daylight and check access first.',
  Films:'Compare film recommendations in a public place, or shortlist a daytime screening.',
  Art:'Look for an accessible public gallery and compare the pieces that catch your interest.',
  Fitness:'Pick a low-pressure walk or public group activity suited to both comfort levels.',
  Travel:'Take a daytime heritage walk and each choose one local place to learn more about.',
  'Board games':'Bring a small game to a public seating area with permission to play.',
  Photography:'Set a simple architecture or nature photo prompt in a public space.',
  Volunteering:'Find a publicly listed volunteering event and check its sign-up rules together.',
}
