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

const PAYMENT_URI = 'requestVirtualPayment'
const QUERY_ORDER_URI = '/xpay/query_order'

function paymentOrderPayload(order = {}) {
  return JSON.stringify({
    offerId: String(order.offerId || ''),
    buyQuantity: 1,
    env: Number(order.env || 0),
    currencyType: 'CNY',
    productId: String(order.productId || ''),
    goodsPrice: Number(order.amountFen || 0),
    outTradeNo: String(order.orderId || ''),
    attach: JSON.stringify({ requestId: String(order.requestId || ''), plan: String(order.plan || '') }),
  })
}

function isPaymentOrderConsumable(order, now = Date.now()) {
  if (!order || order.status !== 'pending' || !order.expiresAt) return false
  const expiresAt = new Date(order.expiresAt).getTime()
  return Number.isFinite(expiresAt) && expiresAt > now
}

function paymentQueryPayload({ openid, env = 0, orderId }) {
  return JSON.stringify({ openid: String(openid || ''), env: Number(env || 0), order_id: String(orderId || '') })
}

function isProviderOrderPaid(providerOrder = {}, expected = {}) {
  const status = Number(providerOrder.status)
  const paid = status === 2 || status === 3 || status === 4
  const paidFee = Number(providerOrder.paid_fee)
  const amountMatches = Number.isFinite(paidFee) && paidFee === Number(expected.amountFen)
  const orderMatches = !providerOrder.order_id || String(providerOrder.order_id) === String(expected.orderId)
  return paid && amountMatches && orderMatches
}

function queryOrderSignature(payload, appKey) {
  if (!appKey || !payload) return ''
  return crypto.createHmac('sha256', String(appKey)).update(`${QUERY_ORDER_URI}&${payload}`).digest('hex')
}

function queryProviderOrder({ openid, orderId, env = 0, accessToken, appKey, apiBase = 'https://api.weixin.qq.com', request = defaultHttpRequest }) {
  if (!openid || !orderId || !accessToken || !appKey) return Promise.resolve(null)
  const payload = paymentQueryPayload({ openid, env, orderId })
  const paySig = queryOrderSignature(payload, appKey)
  const url = `${String(apiBase).replace(/\/$/, '')}${QUERY_ORDER_URI}?access_token=${encodeURIComponent(accessToken)}&pay_sig=${encodeURIComponent(paySig)}`
  return request(url, payload).then((response) => response && Number(response.errcode || 0) === 0 ? response.order || null : null)
}

function defaultHttpRequest(url, body) {
  return new Promise((resolve, reject) => {
    const https = require('https')
    const request = https.request(url, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (response) => {
      let raw = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => { raw += chunk })
      response.on('end', () => {
        try { resolve(JSON.parse(raw)) } catch (error) { reject(error) }
      })
    })
    request.on('error', reject)
    request.write(body)
    request.end()
  })
}

function createPaymentOrder({ openid, requestId, plan, appKey, sessionKey, offerId, env = 0 }) {
  if (!appKey || !sessionKey || !offerId || !openid || !requestId || !plan || !plan.productId) return null
  const orderId = `tp-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`
  const order = { orderId, openid, requestId, productId: plan.productId, plan: plan.plan, amountFen: plan.priceFen, offerId, env }
  const signData = paymentOrderPayload(order)
  const paySig = crypto.createHmac('sha256', String(appKey)).update(`${PAYMENT_URI}&${signData}`).digest('hex')
  const signature = crypto.createHmac('sha256', String(sessionKey)).update(signData).digest('hex')
  return { ...order, signData, paySig, signature }
}

module.exports = { membershipKey, isMembershipActive, nextMembershipExpiry, paymentOrderPayload, isPaymentOrderConsumable, paymentQueryPayload, isProviderOrderPaid, queryOrderSignature, queryProviderOrder, createPaymentOrder, PAYMENT_URI, QUERY_ORDER_URI }
