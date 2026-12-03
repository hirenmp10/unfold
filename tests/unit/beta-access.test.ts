import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import type {NextRequest} from 'next/server'
import type {session} from '@/lib/supabase-server'
import {accessConfiguration,betaGoogle,joinBetaWaitlist} from '@/services/beta-access'

const rpc=vi.hoisted(()=>vi.fn())
vi.mock('server-only',()=>({}))
vi.mock('@/lib/supabase-server',()=>({storageService:()=>({rpc})}))
vi.mock('@/services/beta-registration',()=>({redeemBetaInvitation:vi.fn()}))

const origin='https://preview.example.com'
const authOrigin='https://auth.example.com'
const request=new Request(origin+'/api/register') as unknown as NextRequest
const waitlist={email:'fixture@example.com',captcha:'fixture-token'}

beforeEach(()=>{
  vi.stubEnv('APP_ORIGIN',origin)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',authOrigin)
  vi.stubEnv('BETA_REGISTRATION_MODE','invite_only')
  vi.stubEnv('BETA_TURNSTILE_SITE_KEY','')
  vi.stubEnv('BETA_TURNSTILE_SECRET_KEY','')
  vi.stubEnv('BETA_SMTP_CONFIGURED','false')
  vi.stubEnv('BETA_PUBLIC_REGISTRATION_APPROVED','false')
  vi.stubEnv('BETA_GOOGLE_ENABLED','false')
  rpc.mockResolvedValue({data:true,error:null})
})

afterEach(()=>{
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  rpc.mockReset()
})

function turnstile(mode:string) {
  vi.stubEnv('BETA_TURNSTILE_SITE_KEY','fixture-site-key')
  vi.stubEnv('BETA_TURNSTILE_SECRET_KEY','fixture-secret')
  vi.stubEnv('BETA_REGISTRATION_MODE',mode)
}

describe('private beta integration gates',()=>{
  it('requires challenge, working mail configuration and explicit approval to select public mode',()=>{
    vi.stubEnv('BETA_REGISTRATION_MODE','public')
    expect(accessConfiguration().mode).toBe('invite_only')
    turnstile('public')
    expect(accessConfiguration().mode).toBe('invite_only')
    vi.stubEnv('BETA_SMTP_CONFIGURED','true')
    expect(accessConfiguration().mode).toBe('invite_only')
    vi.stubEnv('BETA_PUBLIC_REGISTRATION_APPROVED','true')
    expect(accessConfiguration().mode).toBe('public')
    turnstile('waitlist')
    expect(accessConfiguration().mode).toBe('waitlist')
  })

  it.each([
    {success:false,hostname:'preview.example.com',action:'waitlist'},
    {success:true,hostname:'another.example.com',action:'waitlist'},
    {success:true,hostname:'preview.example.com',action:'signup'},
  ])('rejects mismatched or unsuccessful challenge responses',async result=>{
    turnstile('waitlist')
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json(result)))
    await expect(joinBetaWaitlist(request,waitlist)).rejects.toMatchObject({status:400})
    expect(rpc).not.toHaveBeenCalledWith('u_beta_waitlist_add',expect.anything())
  })

  it('checks an authorized challenge server-side before recording a waitlist address',async()=>{
    turnstile('waitlist')
    const fetchChallenge=vi.fn().mockResolvedValue(Response.json({success:true,hostname:'preview.example.com',action:'waitlist'}))
    vi.stubGlobal('fetch',fetchChallenge)
    await expect(joinBetaWaitlist(request,waitlist)).resolves.toEqual({})
    expect(fetchChallenge).toHaveBeenCalledOnce()
    const [endpoint,options]=fetchChallenge.mock.calls[0]
    expect(endpoint).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(options.body.get('response')).toBe(waitlist.captcha)
    expect(rpc).toHaveBeenLastCalledWith('u_beta_waitlist_add',{p_email:waitlist.email})
  })

  it('requires an enabled Google provider and an exact Supabase authorization origin',async()=>{
    const signInWithOAuth=vi.fn()
    const db={auth:{signInWithOAuth}} as unknown as Awaited<ReturnType<typeof session>>
    const callback=new URL('/auth/callback',origin)
    await expect(betaGoogle(db,request,callback)).rejects.toMatchObject({status:404})
    expect(signInWithOAuth).not.toHaveBeenCalled()
    vi.stubEnv('BETA_GOOGLE_ENABLED','true')
    signInWithOAuth.mockResolvedValueOnce({data:{url:'https://another.example.com/authorize'}})
    await expect(betaGoogle(db,request,callback)).rejects.toMatchObject({status:503})
    const url=authOrigin+'/auth/v1/authorize?provider=google'
    signInWithOAuth.mockResolvedValueOnce({data:{url}})
    await expect(betaGoogle(db,request,callback)).resolves.toEqual({url})
    expect(signInWithOAuth).toHaveBeenLastCalledWith({provider:'google',options:{redirectTo:callback.href,skipBrowserRedirect:true}})
  })
})
