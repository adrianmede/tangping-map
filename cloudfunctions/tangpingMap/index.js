const cloud = require('wx-server-sdk')
const { LimitError, enforceLimits, createUnlock, verifyUnlock, hasActiveMembership, savePaymentOrder, getPaymentOrder, consumePaymentOrder } = require('./guard')
const { createPaymentOrder, verifyPaymentCallback } = require('./entitlements')
const cities = require('./cities')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, traceUser: true })
const plans = [
  { plan: 'single', productId: String(process.env.PRODUCT_SINGLE_ID || ''), priceFen: 290, durationDays: null, title: '一次性解锁', benefits: ['当前测算的全部地点', '永久保留本次结果'] },
  { plan: 'half_year', productId: String(process.env.PRODUCT_MEMBER_ID || ''), priceFen: 1990, durationDays: 180, title: '半年会员', benefits: ['180 天内全部地点', '每次新测算都可查看完整榜单'] },
]
const isMockPayment = () => String(process.env.MOCK_PAYMENT || '1') !== '0'
async function getSessionKey(loginCode, expectedOpenid, context) {
  const contextSessionKey = context && (context.SESSIONKEY || context.SESSION_KEY || context.session_key)
  if (contextSessionKey) return String(contextSessionKey)
  if (!loginCode || !cloud.openapi || !cloud.openapi.auth || typeof cloud.openapi.auth.code2Session !== 'function') return ''
  try {
    const result = await cloud.openapi.auth.code2Session({ js_code: String(loginCode) })
    const sessionKey = result && (result.session_key || result.sessionKey)
    if (!result || !sessionKey || (result.openid && result.openid !== expectedOpenid)) return ''
    return String(sessionKey)
  } catch (error) {
    console.error('code2Session failed', error && error.message)
    return ''
  }
}
function calculate(inputs = {}) {
  const savingsWan = Math.max(0, Number(inputs.savingsWan) || 0); const age = Math.min(120, Math.max(0, Number(inputs.age) || 0)); const pension = Math.max(0, Number(inputs.monthlyPension) || 0); const annualReturn = Math.max(0, Number(inputs.annualReturn) || 0)
  const principal = savingsWan * 10000; const horizonMonths = Math.max(0, Math.round((85 - age) * 12)); const monthlyRate = annualReturn / 100 / 12
  let drawdown = 0
  if (horizonMonths === 0) drawdown = principal * monthlyRate
  else if (monthlyRate === 0) drawdown = principal / horizonMonths
  else drawdown = principal * monthlyRate / (1 - (1 + monthlyRate) ** -horizonMonths)
  return { monthlyBudget: Math.max(0, pension + drawdown), horizonMonths, formula: '养老金 + 本金按年金公式摊还（活到85岁）' }
}
function ranked(monthlyBudget, lifestyle) {
  const multiplier = lifestyle === '节俭' ? 0.85 : lifestyle === '宽裕' ? 1.25 : 1
  return cities.map((city) => {
    const breakdown = {
      rent: Math.round(city.breakdown.rent * multiplier),
      food: Math.round(city.breakdown.food * multiplier),
      transport: Math.round(city.breakdown.transport * multiplier),
      medical: Math.round(city.breakdown.medical * multiplier),
    }
    const monthlyCost = breakdown.rent + breakdown.food + breakdown.transport + breakdown.medical
    return { ...city, monthlyCost, breakdown, status: monthlyBudget >= monthlyCost ? '躺得起' : monthlyBudget >= monthlyCost * 0.85 ? '勉强' : '躺不起' }
  }).sort((a, b) => a.monthlyCost - b.monthlyCost)
}
function failure(error) { if (error instanceof LimitError) return { ok: false, error: { code: error.code, message: error.message, retryable: true } }; console.error('tangpingMap failed', error && error.message); return { ok: false, error: { code: 'FUNCTION_ERROR', message: '暂时无法完成测算，请稍后重试', retryable: true } } }
exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext(); const { OPENID } = wxContext; const action = event.action || 'summary'; const requestId = event.requestId || `map-${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    if (action === 'plans') return { ok: true, action, plans }
    if (action === 'paymentOrder') {
      const plan = plans.find((item) => item.plan === event.plan) || plans[0]
      if (isMockPayment()) return { ok: true, action, requestId, plan, mode: 'mock' }
      if (!plan.productId) return { ok: false, action, requestId, error: { code: 'PAYMENT_NOT_CONFIGURED', message: '微信虚拟支付商品 ID 尚未配置，暂不能发起支付', retryable: false } }
      const sessionKey = await getSessionKey(event.loginCode, OPENID, wxContext)
      const order = createPaymentOrder({ openid: OPENID, requestId, plan, env: process.env.WX_VIRTUAL_PAYMENT_ENV || 0, offerId: process.env.WX_VIRTUAL_PAYMENT_OFFER_ID, appKey: process.env.WX_VIRTUAL_PAYMENT_APP_KEY, sessionKey })
      if (!order) return { ok: false, action, requestId, error: { code: 'PAYMENT_NOT_CONFIGURED', message: '微信虚拟支付签名服务尚未配置，暂不能发起支付', retryable: false } }
      await savePaymentOrder(order)
      return { ok: true, action, requestId, plan, mode: 'provider-ready', paymentOrder: { orderId: order.orderId, signData: order.signData, paySig: order.paySig, signature: order.signature, mode: process.env.WX_VIRTUAL_PAYMENT_MODE || 'short_series_goods' } }
    }
    if (action === 'unlock' || action === 'paymentQuery') {
      const plan = plans.find((item) => item.plan === event.plan) || plans[0]
      const payment = event.paymentCallback || event.paymentQuery || {}
      if (!isMockPayment()) {
        if (!plan.productId) return { ok: false, action, requestId, error: { code: 'PAYMENT_NOT_CONFIGURED', message: '微信虚拟支付商品 ID 尚未配置，暂不能发放解锁凭证', retryable: false } }
        const order = await getPaymentOrder(payment.orderId)
        if (!order || order.openid !== OPENID || order.requestId !== requestId || order.plan !== plan.plan || order.productId !== plan.productId || order.amountFen !== plan.priceFen) return { ok: false, action, requestId, error: { code: 'PAYMENT_ORDER_INVALID', message: '支付订单无效或已过期', retryable: false } }
        if (!verifyPaymentCallback(payment, { openid: OPENID, plan: plan.plan, productId: plan.productId, amountFen: plan.priceFen }, process.env.PAYMENT_CALLBACK_SECRET || process.env.WX_VIRTUAL_PAYMENT_SIGN_SECRET) || !(await consumePaymentOrder(payment.orderId, payment.transactionId))) return { ok: false, action, requestId, error: { code: 'PAYMENT_REQUIRED', message: '微信支付回调或查单校验未通过，暂不能发放解锁凭证', retryable: false } }
      }
      return { ok: true, action, requestId, unlockToken: await createUnlock(OPENID, requestId, plan.plan, payment), plan, mode: isMockPayment() ? 'mock' : 'provider-ready' }
    }
    await enforceLimits(OPENID)
    const calculation = calculate(event.inputs); const rankedCities = ranked(calculation.monthlyBudget, event.inputs && event.inputs.lifestyle)
    if (action === 'detail') { if (!await verifyUnlock(OPENID, requestId, event.unlockToken)) return { ok: false, action, error: { code: 'UNLOCK_REQUIRED', message: '请先完成解锁', retryable: false } }; return { ok: true, action, requestId, calculation, cities: rankedCities, plans, disclaimer: '本工具仅供娱乐测算，不构成理财建议' } }
    const memberActive = await hasActiveMembership(OPENID)
    return { ok: true, action: 'summary', requestId, calculation, cities: memberActive ? rankedCities : rankedCities.slice(0, 5), lockedCount: memberActive ? 0 : Math.max(0, rankedCities.length - 5), detailLocked: !memberActive, unlockRequired: !memberActive, memberActive, plans, disclaimer: '本工具仅供娱乐测算，不构成理财建议', mode: isMockPayment() ? 'mock' : 'provider-ready' }
  } catch (error) { return failure(error) }
}
