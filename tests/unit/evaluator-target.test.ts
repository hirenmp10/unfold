import {describe,expect,it} from 'vitest'
import {verifyEvaluatorTarget} from '../../scripts/evaluator-target'

const ref='abcdefghijklmnopqrst'
const api=`https://${ref}.supabase.co`
const approved={...process.env,ALLOW_DEMO_SEED:'true',SUPABASE_EVALUATION_PROJECT_REF:ref}

describe('evaluator database target',()=>{
  it('allows the loopback stack and matching hosted direct or session connections',()=>{
    expect(()=>verifyEvaluatorTarget('http://localhost:54321','postgresql://postgres@127.0.0.1:54322/postgres')).not.toThrow()
    expect(()=>verifyEvaluatorTarget(api,`postgresql://postgres@db.${ref}.supabase.co:5432/postgres?sslmode=require`,approved)).not.toThrow()
    expect(()=>verifyEvaluatorTarget(api,`postgresql://postgres.${ref}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=verify-full`,approved)).not.toThrow()
  })

  it('rejects missing operator approval and mismatched project targets',()=>{
    const database=`postgresql://postgres@db.${ref}.supabase.co:5432/postgres?sslmode=require`
    expect(()=>verifyEvaluatorTarget(api,database,{...approved,ALLOW_DEMO_SEED:'false'})).toThrow()
    expect(()=>verifyEvaluatorTarget('https://otherproject.supabase.co',database,approved)).toThrow()
    expect(()=>verifyEvaluatorTarget(api,'postgresql://postgres@127.0.0.1:54322/postgres',approved)).toThrow()
  })

  it('rejects non-TLS hosted database settings and transaction poolers',()=>{
    expect(()=>verifyEvaluatorTarget(api,`postgresql://postgres@db.${ref}.supabase.co:5432/postgres`,approved)).toThrow()
    expect(()=>verifyEvaluatorTarget(api,`postgresql://postgres.${ref}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require`,approved)).toThrow()
  })
})
