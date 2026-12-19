import { describe, expect, it } from 'vitest'
// @ts-expect-error The cloud function helper is plain JavaScript by design.
import { isMembershipActive, nextMembershipExpiry, signPaymentCallback, verifyPaymentCallback } from '../cloudfunctions/tangpingMap/entitlements'

describe('半年会员权益', () => {
  it('按 openid 记录并只由到期时间决定是否有效', () => {
    const now = Date.parse('2026-12-19T00:00:00.000Z')
    const record = { openid: 'openid-a', expiresAt: new Date(now + 180 * 86400000) }
    expect(isMembershipActive(record, now)).toBe(true)
    expect(isMembershipActive({ ...record, openid: 'openid-b' }, now)).toBe(true)
    expect(isMembershipActive({ ...record, expiresAt: new Date(now) }, now)).toBe(false)
    expect(nextMembershipExpiry(record, 180, now).getTime()).toBe(now + 360 * 86400000)
  })
})

describe('支付回调校验', () => {
  it('拒绝缺失签名或篡改金额的回调', () => {
    const secret = 'test-secret'
    const callback = { openid: 'openid-a', productId: 'member', plan: 'half_year', transactionId: 'tx-1', status: 'SUCCESS', amountFen: 1990 }
    const signed = { ...callback, signature: signPaymentCallback(callback, secret) }
    expect(verifyPaymentCallback(signed, { openid: 'openid-a', productId: 'member', plan: 'half_year', amountFen: 1990 }, secret)).toBe(true)
    expect(verifyPaymentCallback({ ...signed, amountFen: 1 }, { openid: 'openid-a', productId: 'member', plan: 'half_year', amountFen: 1990 }, secret)).toBe(false)
    expect(verifyPaymentCallback(callback, { openid: 'openid-a', productId: 'member', plan: 'half_year', amountFen: 1990 }, secret)).toBe(false)
  })
})
