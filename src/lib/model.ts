import type { ProfileInput } from './schema'
import type { factorOrder } from './options'

export type Member = Pick<ProfileInput,'name'|'city'|'gender'|'pronouns'|'prompt'|'prompt_kind'> & {
  id:string; birth_date:string; completed:boolean; deleting:boolean; suspended:boolean; discovery:boolean; photo_enabled:boolean; notifications:boolean; moderator:boolean; is_demo:boolean;
  has_photo:boolean; plan:'monthly'|'quarterly'|null;
  preferences:Omit<ProfileInput,'name'|'city'|'gender'|'pronouns'|'prompt'|'prompt_kind'|'photo_enabled'|'discovery'>|null;
}

export type Card = Pick<ProfileInput,'name'|'city'|'pronouns'|'prompt'|'prompt_kind'|'interests'|'intention'> & { id:string; age:number }
export type Compatibility = {
  score:number; factors:Record<(typeof factorOrder)[number],number>;
  shared_values:string[]; shared_interests:string[]; shared_availability:string[]; shared_intention:string|null; shared_communication:string|null;
}
export type Recommendation = Card & { slot:number; compatibility:Compatibility; related_interests?:boolean }
export type BetaDiscovery = {
  cards:Recommendation[]
  next:{before:string;after:string}|null
  ranking:'hybrid-v2'|'gemini-v2'
}
export type Person = { id:string; name:string }
export type Connection = { id:string; name:string; other_id:string|null; ended:boolean; chat:boolean; stage:string; unread:number }
export type Connections = { incoming:Card[]; outgoing:Person[]; matches:Connection[] }
export type Journey = {
  id:string; me:string; other:Card; question:string; options:string[];
  my_icebreaker:string|null; their_icebreaker:string|null; my_answer:string|null; their_answer:string|null;
  skipped:boolean; chat:boolean; my_photo:boolean|null; photo_enabled:boolean; has_photo:boolean; own_photo_version:string|null; photos:boolean;
}
export type Message = { id:number; match_id:string; sender:string; body:string; created_at:string }
export type Report = {
  id:number; reason:string; notes:string; evidence:string|null; status:'open'|'reviewing'|'resolved'; created_at:string;
  subject:string|null; suspended:boolean; modifiable:boolean; history:{ action:string; created_at:string }[];
}
export type AdminData = { demo:boolean; metrics:Record<string,number>; reports:Report[] }
