import { describe, expect, it } from 'vitest'
// @ts-expect-error The cloud function helper is plain JavaScript by design.
import { createPaymentOrder, getAccessToken, isMembershipActive, isPaymentOrderConsumable, isProviderOrderPaid, membershipKey, nextMembershipExpiry, notifyProvidedGoods, paymentQueryPayload, queryOrderSignature } from '../cloudfunctions/tangpingMap/entitlements'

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

describe('access_token 获取和发货通知', () => {
  it('使用 appid + secret 获取并缓存短期 token，forceRefresh 会重新获取', async () => {
    const calls: Array<{ url: string; body: string; method: string }> = []
    let sequence = 0
    const request = async (url: string, body: string, method: string) => {
      calls.push({ url, body, method })
      sequence += 1
      return { access_token: `token-${sequence}`, expires_in: 7200 }
    }
    const first = await getAccessToken({ appId: 'wx-test', appSecret: 'secret-test', apiBase: 'https://api.test', request, forceRefresh: true, now: 1_000_000 })
    const cached = await getAccessToken({ appId: 'wx-test', appSecret: 'secret-test', apiBase: 'https://api.test', request, now: 1_001_000 })
    const refreshed = await getAccessToken({ appId: 'wx-test', appSecret: 'secret-test', apiBase: 'https://api.test', request, forceRefresh: true, now: 1_002_000 })
    expect(first).toBe('token-1')
    expect(cached).toBe('token-1')
    expect(refreshed).toBe('token-2')
    expect(calls).toHaveLength(2)
    expect(calls[0].method).toBe('GET')
    expect(calls[0].body).toBe('')
    expect(calls[0].url).toContain('/cgi-bin/token?grant_type=client_credential')
  })

  it('token 请求失败时不会伪造 token，后续刷新请求成功即可恢复', async () => {
    let attempts = 0
    const request = async () => {
      attempts += 1
      if (attempts === 1) throw new Error('temporary network failure')
      return { access_token: 'token-after-retry', expires_in: 7200 }
    }
    await expect(getAccessToken({ appId: 'wx-retry', appSecret: 'secret-retry', request, forceRefresh: true, now: 2_000_000 })).rejects.toThrow('temporary network failure')
    await expect(getAccessToken({ appId: 'wx-retry', appSecret: 'secret-retry', request, forceRefresh: true, now: 2_000_000 })).resolves.toBe('token-after-retry')
    expect(attempts).toBe(2)
  })

  it('发货通知按微信订单号发送，失败可识别并由上层重试', async () => {
    const calls: Array<{ url: string; body: string }> = []
    const request = async (url: string, body: string) => {
      calls.push({ url, body })
      return calls.length === 1 ? { errcode: 40001, errmsg: 'invalid credential' } : { errcode: 0 }
    }
    const failed = await notifyProvidedGoods({ wxOrderId: 'wx-order-1', env: 1, accessToken: 'expired', apiBase: 'https://api.test', request })
    expect(failed).toBe(false)
    const succeeded = await notifyProvidedGoods({ wxOrderId: 'wx-order-1', env: 1, accessToken: 'fresh', apiBase: 'https://api.test', request })
    expect(succeeded).toBe(true)
    expect(JSON.parse(calls[1].body)).toEqual({ wx_order_id: 'wx-order-1', env: 1 })
    expect(calls[0].url).toContain('/xpay/notify_provide_goods?access_token=expired')
  })

  it('缺少 token 或订单标识时拒绝发货通知', async () => {
    const request = async () => ({ errcode: 0 })
    expect(await notifyProvidedGoods({ wxOrderId: 'wx-order-1', request })).toBe(false)
    expect(await notifyProvidedGoods({ accessToken: 'token', request })).toBe(false)
  })
})
