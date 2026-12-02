import {afterEach,describe,expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
import { freeGemini } from '@/services/beta-ai'

const enabled={BETA_AI_PROVIDER:'gemini',BETA_AI_NO_BILLING:'true',GEMINI_API_KEY:'test-only',GEMINI_MODEL:'gemini-3.1-flash-lite'}

afterEach(()=>vi.unstubAllGlobals())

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
