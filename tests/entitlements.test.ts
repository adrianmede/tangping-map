import { describe, expect, it } from 'vitest'
// @ts-expect-error The cloud function helper is plain JavaScript by design.
import { createPaymentOrder, isMembershipActive, isPaymentOrderConsumable, isProviderOrderPaid, membershipKey, nextMembershipExpiry, paymentQueryPayload, queryOrderSignature } from '../cloudfunctions/tangpingMap/entitlements'

describe('半年会员权益', () => {
  it('按 openid 记录并只由到期时间决定是否有效', () => {
    const now = Date.parse('2026-12-19T00:00:00.000Z')
    const record = { openid: 'openid-a', expiresAt: new Date(now + 180 * 86400000) }
    expect(isMembershipActive(record, now)).toBe(true)
    expect(isMembershipActive({ ...record, openid: 'openid-b' }, now)).toBe(true)
    expect(isMembershipActive({ ...record, expiresAt: new Date(now) }, now)).toBe(false)
    expect(nextMembershipExpiry(record, 180, now).getTime()).toBe(now + 360 * 86400000)
    expect(membershipKey('openid-a')).not.toBe(membershipKey('openid-b'))
  })
})

describe('支付订单重放保护', () => {
  it('只允许未过期的 pending 订单消费一次', () => {
    const now = Date.parse('2026-12-19T00:00:00.000Z')
    const pending = { status: 'pending', expiresAt: new Date(now + 60_000) }
    expect(isPaymentOrderConsumable(pending, now)).toBe(true)
    expect(isPaymentOrderConsumable({ ...pending, status: 'consumed' }, now)).toBe(false)
    expect(isPaymentOrderConsumable({ ...pending, expiresAt: new Date(now) }, now)).toBe(false)
  })
})

describe('支付订单签名', () => {
  it('订单签名绑定用户、请求和商品，不能复用静态支付参数', () => {
    const plan = { plan: 'half_year', productId: 'member', priceFen: 1990 }
    const first = createPaymentOrder({ openid: 'openid-a', requestId: 'request-a', plan, offerId: 'offer-1', appKey: 'app-key', sessionKey: 'session-a' })
    const second = createPaymentOrder({ openid: 'openid-b', requestId: 'request-b', plan, offerId: 'offer-1', appKey: 'app-key', sessionKey: 'session-b' })
    expect(first).toBeTruthy()
    expect(second).toBeTruthy()
    expect(first.orderId).not.toBe(second.orderId)
    expect(first.openid).toBe('openid-a')
    expect(second.openid).toBe('openid-b')
    const firstSignData = JSON.parse(first.signData)
    const secondSignData = JSON.parse(second.signData)
    expect(firstSignData.offerId).toBe('offer-1')
    expect(firstSignData.productId).toBe('member')
    expect(firstSignData.buyQuantity).toBe(1)
    expect(firstSignData.goodsPrice).toBe(1990)
    expect(firstSignData.outTradeNo).toBe(first.orderId)
    expect(firstSignData.currencyType).toBe('CNY')
    expect(first.paySig).not.toBe(second.paySig)
    expect(first.signature).not.toBe(second.signature)
    expect(secondSignData.productId).toBe('member')
  })

  it('没有云端商品 ID 时拒绝生成支付订单', () => {
    expect(createPaymentOrder({ openid: 'openid-a', requestId: 'request-a', plan: { plan: 'single', productId: '', priceFen: 290 }, offerId: 'offer-1', appKey: 'app-key', sessionKey: 'session-a' })).toBeNull()
    expect(createPaymentOrder({ openid: 'openid-a', requestId: 'request-a', plan: { plan: 'single', productId: 'single', priceFen: 290 }, offerId: '', appKey: 'app-key', sessionKey: 'session-a' })).toBeNull()
  })
})

describe('服务端微信查单', () => {
  it('查单请求只绑定 openid 和 outTradeNo，支付状态和金额均需匹配', () => {
    const payload = paymentQueryPayload({ openid: 'openid-a', env: 0, orderId: 'tp-order-a' })
    expect(JSON.parse(payload)).toEqual({ openid: 'openid-a', env: 0, order_id: 'tp-order-a' })
    expect(queryOrderSignature(payload, 'app-key')).toHaveLength(64)
    expect(isProviderOrderPaid({ status: 2, order_id: 'tp-order-a', paid_fee: 290 }, { orderId: 'tp-order-a', amountFen: 290 })).toBe(true)
    expect(isProviderOrderPaid({ status: 2, order_id: 'tp-order-a', paid_fee: 1 }, { orderId: 'tp-order-a', amountFen: 290 })).toBe(false)
    expect(isProviderOrderPaid({ status: 1, order_id: 'tp-order-a', paid_fee: 290 }, { orderId: 'tp-order-a', amountFen: 290 })).toBe(false)
  })
})
