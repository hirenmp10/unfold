import {describe,expect,it} from 'vitest'
import {hasRecentRecovery} from '../../src/lib/recovery'

describe('password recovery assurance',()=>{
  const now=10_000

  it('requires a recent recovery timestamp from verified claims',()=>{
    expect(hasRecentRecovery([{method:'recovery',timestamp:now-30}],now)).toBe(true)
    expect(hasRecentRecovery([{method:'recovery',timestamp:now-900}],now)).toBe(false)
    expect(hasRecentRecovery([{method:'recovery',timestamp:now+1}],now)).toBe(false)
  })

  it('rejects a login, legacy or malformed claim',()=>{
    for (const input of [null,{},['recovery'],[{method:'password',timestamp:now}],[{method:'recovery',timestamp:'9999'}]]) {
      expect(hasRecentRecovery(input,now)).toBe(false)
    }
  })
})
