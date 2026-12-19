const cloud = require('wx-server-sdk')
const { LimitError, enforceLimits, createUnlock, verifyUnlock, hasActiveMembership } = require('./guard')
const { verifyPaymentCallback } = require('./entitlements')
const cities = require('./cities')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, traceUser: true })
const plans = [
  { plan: 'single', productId: process.env.PRODUCT_SINGLE_ID || 'tangping_unlock_29', priceFen: 290, durationDays: null, title: '一次性解锁', benefits: ['当前测算的全部地点', '永久保留本次结果'] },
  { plan: 'half_year', productId: process.env.PRODUCT_MEMBER_ID || 'tangping_member_1990_6m', priceFen: 1990, durationDays: 180, title: '半年会员', benefits: ['180 天内全部地点', '每次新测算都可查看完整榜单'] },
]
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
  return cities.map((city) => { const monthlyCost = Math.round(city.monthlyCost * multiplier); return { ...city, monthlyCost, status: monthlyBudget >= monthlyCost ? '躺得起' : monthlyBudget >= monthlyCost * 0.85 ? '勉强' : '躺不起' } }).sort((a, b) => a.monthlyCost - b.monthlyCost)
}
function failure(error) { if (error instanceof LimitError) return { ok: false, error: { code: error.code, message: error.message, retryable: true } }; console.error('tangpingMap failed', error && error.message); return { ok: false, error: { code: 'FUNCTION_ERROR', message: '暂时无法完成测算，请稍后重试', retryable: true } } }
exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext(); const action = event.action || 'summary'; const requestId = event.requestId || `map-${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    if (action === 'plans') return { ok: true, action, plans }
    if (action === 'paymentOrder') {
      const plan = plans.find((item) => item.plan === event.plan) || plans[0]
      if (process.env.MOCK_PAYMENT !== '0') return { ok: true, action, requestId, plan, mode: 'mock' }
      const signData = process.env.WX_VIRTUAL_PAYMENT_SIGN_DATA
      const paySig = process.env.WX_VIRTUAL_PAYMENT_PAY_SIG
      const signature = process.env.WX_VIRTUAL_PAYMENT_SIGNATURE
      if (!signData || !paySig || !signature) return { ok: false, action, requestId, error: { code: 'PAYMENT_NOT_CONFIGURED', message: '微信虚拟支付尚未配置，暂不能发起支付', retryable: false } }
      return { ok: true, action, requestId, plan, mode: 'provider-ready', paymentOrder: { signData, paySig, signature, mode: process.env.WX_VIRTUAL_PAYMENT_MODE || 'short_series', zoneId: process.env.WX_VIRTUAL_PAYMENT_ZONE_ID || '1', productId: plan.productId, goodsPrice: plan.priceFen, goodsCount: 1 } }
    }
    if (action === 'unlock') {
      const plan = plans.find((item) => item.plan === event.plan) || plans[0]
      const payment = { ...(event.paymentCallback || {}), openid: OPENID }
      if (process.env.MOCK_PAYMENT === '0' && !verifyPaymentCallback(payment, { openid: OPENID, plan: plan.plan, productId: plan.productId, amountFen: plan.priceFen }, process.env.PAYMENT_CALLBACK_SECRET)) return { ok: false, action, requestId, error: { code: 'PAYMENT_REQUIRED', message: '支付回调校验未通过，暂不能发放解锁凭证', retryable: false } }
      return { ok: true, action, requestId, unlockToken: await createUnlock(OPENID, requestId, plan.plan, payment), plan, mode: process.env.MOCK_PAYMENT === '0' ? 'provider-ready' : 'mock' }
    }
    await enforceLimits(OPENID)
    const calculation = calculate(event.inputs); const rankedCities = ranked(calculation.monthlyBudget, event.inputs && event.inputs.lifestyle)
    if (action === 'detail') { if (!await verifyUnlock(OPENID, requestId, event.unlockToken)) return { ok: false, action, error: { code: 'UNLOCK_REQUIRED', message: '请先完成解锁', retryable: false } }; return { ok: true, action, requestId, calculation, cities: rankedCities, plans, disclaimer: '本工具仅供娱乐测算，不构成理财建议' } }
    const memberActive = await hasActiveMembership(OPENID)
    return { ok: true, action: 'summary', requestId, calculation, cities: memberActive ? rankedCities : rankedCities.slice(0, 5), lockedCount: memberActive ? 0 : Math.max(0, rankedCities.length - 5), detailLocked: !memberActive, unlockRequired: !memberActive, memberActive, plans, disclaimer: '本工具仅供娱乐测算，不构成理财建议', mode: process.env.MOCK_PAYMENT === '0' ? 'provider-ready' : 'mock' }
  } catch (error) { return failure(error) }
}
