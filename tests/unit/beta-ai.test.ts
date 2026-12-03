import {afterEach,describe,expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
const reserve=vi.hoisted(()=>vi.fn())
vi.mock('@/lib/supabase-server',()=>({storageService:()=>({rpc:reserve})}))
import type {session} from '@/lib/supabase-server'
import {betaRanking,freeGemini} from '@/services/beta-ai'

const enabled={BETA_AI_PROVIDER:'gemini',BETA_AI_NO_BILLING:'true',GEMINI_API_KEY:'test-only',GEMINI_MODEL:'gemini-3.1-flash-lite'}

afterEach(()=>{
  reserve.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('beta Gemini provider',()=>{
  it('requires an explicit no-billing setup and a reviewed model',()=>{
    expect(freeGemini({})).toBeNull()
    expect(freeGemini({...enabled,BETA_AI_NO_BILLING:'false'})).toBeNull()
    expect(freeGemini({...enabled,GEMINI_MODEL:'unapproved'})).toBeNull()
  })

  it('uses server headers and accepts a validated structured response',async()=>{
    const input={theme:'Small joys'}
    const expected='What is a small joy you look forward to?'
    const call=vi.fn().mockResolvedValue(Response.json({candidates:[{content:{parts:[{text:JSON.stringify({suggestions:[expected]})}]}}]}))
    vi.stubGlobal('fetch',call)
    await expect(freeGemini(enabled)?.generate('Draft a question',input)).resolves.toEqual([expected])
    expect(call).toHaveBeenCalledOnce()
    const [endpoint,request]=call.mock.calls[0]
    expect(endpoint).not.toContain('test-only')
    expect(request.headers['x-goog-api-key']).toBe('test-only')
    expect(JSON.parse(JSON.parse(request.body).contents[0].parts[0].text).facts).toEqual(input)
  })

  it('rejects malformed suggestions and provider outages',async()=>{
    const envelope=Response.json({candidates:[{content:{parts:[{text:'{"suggestions":["This is a link: https://example.com"]}'}]}}]})
    vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(envelope).mockResolvedValueOnce(new Response(null,{status:503})))
    const provider=freeGemini(enabled)!
    await expect(provider.generate('Draft a question',{})).rejects.toThrow()
    await expect(provider.generate('Draft a question',{})).rejects.toThrow('Provider unavailable')
  })
})

function rankingFixture(options:{plus?:boolean;removed?:boolean;providerStatus?:number}={}) {
  for(const [name,value] of Object.entries(enabled))vi.stubEnv(name,value)
  const candidates=[
    {id:'fixture-1',slot:1,name:'Do not send name',compatibility:{factors:{communication:70,intention:100,values:30}}},
    {id:'fixture-2',slot:2,name:'Keep out of provider payload',compatibility:{factors:{communication:100,intention:100,values:100}}},
  ]
  const baseline={ranking:'fixture-baseline',cards:candidates}
  const current=options.removed?{...baseline,cards:[candidates[0]]}:baseline
  const discovery=vi.fn().mockResolvedValueOnce({data:baseline}).mockResolvedValue({data:current})
  const db={rpc:vi.fn((operation:string)=>operation==='u_beta_discovery'?discovery():Promise.resolve({data:options.plus??true}))}
  reserve.mockResolvedValue({error:null})
  const provider=vi.fn().mockResolvedValue(options.providerStatus?new Response(null,{status:options.providerStatus}):Response.json({
    candidates:[{content:{parts:[{text:JSON.stringify({suggestions:['{"order":[2,1]}']})}]}}],
  }))
  vi.stubGlobal('fetch',provider)
  return {db:db as unknown as Awaited<ReturnType<typeof session>>,provider,baseline,current,candidates,discovery}
}

describe('synthetic verification of Gemini reranking',()=>{
  it('applies the provider permutation and sends only anonymous slots and derived factors',async()=>{
    const {db,provider,candidates,discovery}=rankingFixture()
    const result=await betaRanking(db,'synthetic-member')
    expect(result.ranking).toBe('gemini-v2')
    expect(result.cards.map(card=>[card.id,card.slot])).toEqual([['fixture-2',1],['fixture-1',2]])
    expect(reserve).toHaveBeenCalledWith('u_beta_ai_reserve',{p_member:'synthetic-member'})
    expect(discovery).toHaveBeenCalledTimes(2)
    expect(provider).toHaveBeenCalledOnce()
    const [,request]=provider.mock.calls[0]
    const input=JSON.parse(JSON.parse(request.body).contents[0].parts[0].text)
    expect(input.facts).toEqual({rows:candidates.map(({compatibility,slot})=>({slot,factors:compatibility.factors}))})
  })

  it('drops a provider permutation if an eligible profile disappeared during generation',async()=>{
    const {db,current}=rankingFixture({removed:true})
    await expect(betaRanking(db,'synthetic-member')).resolves.toEqual(current)
  })

  it('skips the external request when disabled or the member quota is reached',async()=>{
    const {db,baseline,provider}=rankingFixture({plus:false})
    await expect(betaRanking(db,'synthetic-member')).resolves.toEqual(baseline)
    expect(reserve).not.toHaveBeenCalled()
    expect(provider).not.toHaveBeenCalled()
    const eligible=rankingFixture()
    reserve.mockResolvedValue({error:{code:'P0429'}})
    await expect(betaRanking(eligible.db,'synthetic-member')).resolves.toEqual(eligible.baseline)
    expect(eligible.provider).not.toHaveBeenCalled()
  })

  it('keeps the baseline on provider errors',async()=>{
    const {db,baseline}=rankingFixture({providerStatus:503})
    await expect(betaRanking(db,'synthetic-member')).resolves.toEqual(baseline)
  })
})
