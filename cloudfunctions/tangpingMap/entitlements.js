const crypto = require('crypto')

const membershipKey = (openid) => crypto.createHash('sha1').update(`tangpingMap:membership:${openid}`).digest('hex')

function isMembershipActive(record, now = Date.now()) {
  if (!record || !record.openid || !record.expiresAt) return false
  return new Date(record.expiresAt).getTime() > now
}

function nextMembershipExpiry(existing, durationDays, now = Date.now()) {
  const currentExpiry = existing && existing.expiresAt ? new Date(existing.expiresAt).getTime() : 0
  const base = Math.max(now, Number.isFinite(currentExpiry) ? currentExpiry : 0)
  return new Date(base + durationDays * 86400000)
}

function paymentPayload(callback = {}) {
  return [callback.openid, callback.productId, callback.plan, callback.transactionId, callback.status, callback.amountFen].map((value) => String(value || '')).join('|')
}

function paymentOrderPayload(order = {}) {
  return JSON.stringify({
    offerId: String(order.productId || ''),
    buyQuantity: 1,
    env: Number(order.env || 0),
    currencyType: 'CNY',
    productId: String(order.productId || ''),
    price: Number(order.amountFen || 0),
  })
}

function isPaymentOrderConsumable(order, now = Date.now()) {
  if (!order || order.status !== 'pending' || !order.expiresAt) return false
  const expiresAt = new Date(order.expiresAt).getTime()
  return Number.isFinite(expiresAt) && expiresAt > now
}

function createPaymentOrder({ openid, requestId, plan, secret, env = 0 }) {
  if (!secret || !openid || !requestId || !plan || !plan.productId) return null
  const orderId = `tp-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`
  const order = { orderId, openid, requestId, productId: plan.productId, plan: plan.plan, amountFen: plan.priceFen, env }
  const signData = paymentOrderPayload(order)
  const paySig = crypto.createHmac('sha256', String(secret)).update(signData).digest('hex')
  const signature = crypto.createHmac('sha256', String(secret)).update(`${signData}|${paySig}`).digest('hex')
  return { ...order, signData, paySig, signature }
}

function signPaymentCallback(callback, secret) {
  return crypto.createHmac('sha256', String(secret || '')).update(paymentPayload(callback)).digest('hex')
}

function verifyPaymentCallback(callback, expected = {}, secret) {
  if (!secret || !callback || callback.status !== 'SUCCESS' || !callback.transactionId) return false
  if (callback.openid !== expected.openid || callback.productId !== expected.productId || (expected.plan && callback.plan !== expected.plan) || Number(callback.amountFen) !== Number(expected.amountFen)) return false
  const actual = String(callback.signature || '')
  const expectedSignature = signPaymentCallback(callback, secret)
  if (!actual || actual.length !== expectedSignature.length) return false
  return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expectedSignature))
}

module.exports = { membershipKey, isMembershipActive, nextMembershipExpiry, paymentPayload, paymentOrderPayload, isPaymentOrderConsumable, createPaymentOrder, signPaymentCallback, verifyPaymentCallback }
