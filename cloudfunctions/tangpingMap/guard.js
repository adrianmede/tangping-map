const cloud = require('wx-server-sdk')
const crypto = require('crypto')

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
async function createUnlock(openid, requestId, plan = 'single') {
  const token = crypto.randomBytes(24).toString('hex')
  await db.collection('unlock_records').doc(unlockId(openid, requestId)).set({ data: { openid, functionName: 'tangpingMap', requestId, token, plan, mode: process.env.MOCK_PAYMENT === '0' ? 'provider-ready' : 'mock', createdAt: new Date(), expiresAt: plan === 'half_year' ? new Date(Date.now() + 180 * 86400000) : null } })
  return token
}
async function verifyUnlock(openid, requestId, token) {
  if (!openid || !requestId || !token) return false
  try {
    const snapshot = await db.collection('unlock_records').doc(unlockId(openid, requestId)).get()
    const data = snapshot.data
    if (!data || data.token !== token) return false
    if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()) return false
    return true
  } catch { return false }
}

module.exports = { LimitError, enforceLimits, createUnlock, verifyUnlock }
