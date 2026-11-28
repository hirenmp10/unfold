import { describe,expect,it } from 'vitest'
import { isAdult,operations,profile,registration } from '../../src/lib/schema'

describe('adult registration',()=>{
  it('uses the Asia/Kolkata calendar day at the eighteenth birthday',()=>{
    expect(isAdult('2008-11-28',new Date('2026-11-27T18:29:59Z'))).toBe(false)
    expect(isAdult('2008-11-28',new Date('2026-11-27T18:30:00Z'))).toBe(true)
  })
  it('rejects impossible dates, future dates and dates before the supported range',()=>{
    for (const date of ['2008-02-30','2028-01-01','1899-10-20','x','28-11-2008']) {
      expect(isAdult(date,new Date('2026-11-28T00:00:00Z'))).toBe(false)
    }
  })
  it('requires both affirmative declarations and a valid password',()=>{
    const valid={email:'adult@example.com',password:'example-password',birth_date:'1998-11-28',adult:true,privacy:true}
    expect(registration.safeParse(valid).success).toBe(true)
    for (const change of [{adult:false},{privacy:false},{password:'1234567'},{birth_date:'2022-10-15'}]) {
      expect(registration.safeParse({...valid,...change}).success).toBe(false)
    }
  })
})

describe('request validation',()=>{
  const id='7a77e88f-899a-4f01-8653-7330fb89a1f0'
  it('normalizes messages and rejects blank, excess length and invalid resource IDs',()=>{
    expect(operations.send.parse({p_match:id,p_body:'  hi  '}).p_body).toBe('hi')
    expect(operations.send.safeParse({p_match:id,p_body:' '} ).success).toBe(false)
    expect(operations.send.safeParse({p_match:id,p_body:'a'.repeat(1501)}).success).toBe(false)
    expect(operations.send.safeParse({p_match:'bad',p_body:'Hi'}).success).toBe(false)
  })
  it('rejects invalid report categories, plan names and deletion confirmation',()=>{
    expect(operations.report.safeParse({p_target:id,p_reason:'unk',p_notes:''}).success).toBe(false)
    expect(operations.plan.safeParse({p_plan:'weekly'}).success).toBe(false)
    expect(operations.delete.safeParse({confirm:'delete'}).success).toBe(false)
  })
  it('requires distinct selected preferences and valid ranges',()=>{
    const valid={name:'Aanya',gender:'Woman',pronouns:'',city:'Bengaluru',looking_for:['Man'],min_age:22,max_age:32,
      intention:'Long-term relationship',strict_intention:false,interests:['Reading'],personal_values:['Kindness'],lifestyle:2,
      communication:'Thoughtful messages',availability:['Sunday'],prompt_kind:'My ideal Sunday',prompt:'A walk through the park.'}
    expect(profile.safeParse(valid).success).toBe(true)
    expect(profile.safeParse({...valid,interests:['Reading','Reading']}).success).toBe(false)
    expect(profile.safeParse({...valid,max_age:20}).success).toBe(false)
    expect(profile.safeParse({...valid,city:'101 Example Street'}).success).toBe(false)
  })
})
