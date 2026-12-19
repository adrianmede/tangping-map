const cloud = require('wx-server-sdk')
const crypto = require('crypto')
const { membershipKey, isMembershipActive, nextMembershipExpiry, isPaymentOrderConsumable } = require('./entitlements')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, traceUser: true })
const db = cloud.database()

class LimitError extends Error { constructor(message) { super(message); this.code = 'RATE_LIMITED' } }
const valueFromEnv = (name, fallback) => Number.isFinite(Number(process.env[name])) && Number(process.env[name]) > 0 ? Number(process.env[name]) : fallback
const hashId = (value) => crypto.createHash('sha1').update(value).digest('hex')
const dayKey = (date = new Date()) => date.toISOString().slice(0, 10)
const minuteKey = (date = new Date()) => date.toISOString().slice(0, 16).replace(':', '')

async function bump(transaction, key, limit, metadata) {
  const ref = transaction.collection('ai_rate_limits').doc(hashId(key))
  let snapshot = null
  try { snapshot = await ref.get() } catch (error) { if (!String(error.errCode || error.message).includes('not exist')) throw error }
  const current = snapshot && snapshot.data ? Number(snapshot.data.count || 0) : 0
  if (current >= limit) throw new LimitError('当前请求较多，请稍后再试')
  const data = { ...metadata, count: current + 1, limit, updatedAt: new Date() }
  if (snapshot && snapshot.data) return ref.update({ data })
  return ref.set({ data })
}

async function enforceLimits(openid) {
  const now = new Date(); const day = dayKey(now); const minute = minuteKey(now); const user = openid || 'anonymous'
  await db.runTransaction(async (transaction) => {
    await bump(transaction, `tangping:minute:${user}:${minute}`, valueFromEnv('USER_MINUTE_AI_LIMIT', 5), { openid: user, bucket: minute, functionName: 'tangpingMap' })
    await bump(transaction, `tangping:user-day:${user}:${day}`, valueFromEnv('USER_DAILY_AI_LIMIT', 30), { openid: user, bucket: day, functionName: 'tangpingMap' })
    await bump(transaction, `tangping:global-day:${day}`, valueFromEnv('GLOBAL_DAILY_AI_LIMIT', 1000), { openid: user, bucket: day, scope: 'global', functionName: 'tangpingMap' })
  })
}

const unlockId = (openid, requestId) => hashId(`${openid}:tangpingMap:${requestId}`)
const paymentId = (transactionId) => hashId(`tangpingMap:payment:${transactionId}`)
const paymentOrderId = (orderId) => hashId(`tangpingMap:payment-order:${orderId}`)

async function getMembership(openid) {
  if (!openid) return null
  try {
    const snapshot = await db.collection('tangping_memberships').doc(membershipKey(openid)).get()
    return snapshot.data || null
  } catch (error) {
    if (String(error.errCode || error.message).includes('not exist')) return null
    throw error
  }
}

async function hasActiveMembership(openid) {
  return isMembershipActive(await getMembership(openid))
}

async function grantMembership(openid, durationDays) {
  const existing = await getMembership(openid)
  const expiresAt = nextMembershipExpiry(existing, durationDays)
  await db.collection('tangping_memberships').doc(membershipKey(openid)).set({ data: { openid, functionName: 'tangpingMap', plan: 'half_year', expiresAt, updatedAt: new Date() } })
  return expiresAt
}

async function getClaimedPayment(transactionId) {
  if (!transactionId) return null
  try {
    const snapshot = await db.collection('tangping_payment_records').doc(paymentId(transactionId)).get()
    return snapshot.data || null
  } catch (error) {
    if (String(error.errCode || error.message).includes('not exist')) return null
    throw error
  }
}

async function savePaymentOrder(order) {
  await db.collection('tangping_payment_orders').doc(paymentOrderId(order.orderId)).set({ data: { ...order, status: 'pending', createdAt: new Date(), expiresAt: new Date(Date.now() + 10 * 60 * 1000) } })
}

async function getPaymentOrder(orderId) {
  if (!orderId) return null
  try {
    const snapshot = await db.collection('tangping_payment_orders').doc(paymentOrderId(orderId)).get()
    return snapshot.data || null
  } catch (error) {
    if (String(error.errCode || error.message).includes('not exist')) return null
    throw error
  }
}

async function consumePaymentOrder(orderId, transactionId) {
  if (!orderId || !transactionId) return false
  return db.runTransaction(async (transaction) => {
    const ref = transaction.collection('tangping_payment_orders').doc(paymentOrderId(orderId))
    let snapshot
    try { snapshot = await ref.get() } catch (error) {
      if (String(error.errCode || error.message).includes('not exist')) return false
      throw error
    }
    const order = snapshot && snapshot.data
    // A retry after the provider notification failed must be able to continue
    // the same delivery attempt without consuming the order twice. A different
    // transaction can never reuse an already consumed order.
    if (order && order.status === 'consumed' && order.transactionId === transactionId) return true
    if (!isPaymentOrderConsumable(order)) return false
    await ref.update({ data: { status: 'consumed', transactionId, consumedAt: new Date() } })
    return true
  })
}

async function createUnlock(openid, requestId, plan = 'single', payment = {}) {
  const claimed = await getClaimedPayment(payment.transactionId)
  if (claimed) {
    if (claimed.openid !== openid || claimed.plan !== plan) throw new Error('支付回调已被其他用户使用')
    return claimed.unlockToken
  }
  const token = crypto.randomBytes(24).toString('hex')
  const expiresAt = plan === 'half_year' ? await grantMembership(openid, 180) : null
  await db.collection('unlock_records').doc(unlockId(openid, requestId)).set({ data: { openid, functionName: 'tangpingMap', requestId, token, plan, mode: process.env.MOCK_PAYMENT === '0' ? 'provider-ready' : 'mock', createdAt: new Date(), expiresAt } })
  if (payment.transactionId) await db.collection('tangping_payment_records').doc(paymentId(payment.transactionId)).set({ data: { openid, plan, transactionId: payment.transactionId, orderId: payment.orderId || null, unlockToken: token, createdAt: new Date() } })
  return token
}
async function verifyUnlock(openid, requestId, token) {
  if (await hasActiveMembership(openid)) return true
  if (!openid || !requestId || !token) return false
  try {
    const snapshot = await db.collection('unlock_records').doc(unlockId(openid, requestId)).get()
    const data = snapshot.data
    if (!data || data.token !== token) return false
    if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()) return false
    return true
  } catch { return false }
}

module.exports = { LimitError, enforceLimits, createUnlock, verifyUnlock, getMembership, hasActiveMembership, grantMembership, savePaymentOrder, getPaymentOrder, consumePaymentOrder }
