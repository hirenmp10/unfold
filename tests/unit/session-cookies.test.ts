import {describe,expect,it} from 'vitest'
import {authCookieOptions,rememberedSeconds} from '@/lib/session-cookies'

describe('beta session cookies',()=>{
  it('remembers sign-in securely without inheriting an unbounded lifetime',()=>{
    expect(authCookieOptions({path:'/',maxAge:34560000},true,true,true)).toEqual({
      path:'/',sameSite:'lax',httpOnly:true,secure:true,maxAge:rememberedSeconds,
    })
  })

  it('removes persistence for a session-only sign-in and preserves logout deletion',()=>{
    const cookie=authCookieOptions({path:'/',maxAge:90,expires:new Date(0)},true,true,false)
    expect(cookie).not.toHaveProperty('maxAge')
    expect(cookie).not.toHaveProperty('expires')
    expect(authCookieOptions({path:'/',maxAge:0},true,true,false).maxAge).toBe(0)
  })

  it('preserves the evaluator browser-client cookie contract',()=>{
    expect(authCookieOptions({path:'/',maxAge:300,httpOnly:false},false,true,false)).toMatchObject({
      httpOnly:false,maxAge:300,
    })
  })
})
