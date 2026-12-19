const cloud = require('wx-server-sdk')
const { LimitError, enforceLimits, createUnlock, verifyUnlock } = require('./guard')
const cities = require('./cities')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, traceUser: true })

function calculate(inputs = {}) {
  const savingsWan = Math.max(0, Number(inputs.savingsWan) || 0); const age = Math.min(120, Math.max(0, Number(inputs.age) || 0)); const pension = Math.max(0, Number(inputs.monthlyPension) || 0); const annualReturn = Math.max(0, Number(inputs.annualReturn) || 0)
  const principal = savingsWan * 10000; const horizonMonths = Math.max(0, Math.round((85 - age) * 12)); const monthlyRate = annualReturn / 100 / 12
  let drawdown = 0
  if (horizonMonths === 0) drawdown = principal * monthlyRate
  else if (monthlyRate === 0) drawdown = principal / horizonMonths
  else drawdown = principal * monthlyRate / (1 - (1 + monthlyRate) ** -horizonMonths)
  return { monthlyBudget: Math.max(0, pension + drawdown), horizonMonths, formula: '养老金 + 本金按年金公式摊还（活到85岁）' }
}

function ranked(monthlyBudget, lifestyle) { const multiplier = lifestyle === '节俭' ? 0.85 : lifestyle === '宽裕' ? 1.25 : 1; return cities.map((city) => { const monthlyCost = Math.round(city.monthlyCost * multiplier); return { ...city, monthlyCost, status: monthlyBudget >= monthlyCost ? '躺得起' : monthlyBudget >= monthlyCost * 0.85 ? '勉强' : '躺不起' } }) }
function failure(error) { if (error instanceof LimitError) return { ok: false, error: { code: error.code, message: error.message, retryable: true } }; console.error('tangpingMap failed', error && error.message); return { ok: false, error: { code: 'FUNCTION_ERROR', message: '暂时无法完成测算，请稍后重试', retryable: true } } }

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext(); const action = event.action || 'summary'; const requestId = event.requestId || `map-${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    if (action === 'unlock') return { ok: true, action, requestId, unlockToken: await createUnlock(OPENID, requestId), mode: 'mock' }
    await enforceLimits(OPENID)
    const calculation = calculate(event.inputs)
    const rankedCities = ranked(calculation.monthlyBudget, event.inputs && event.inputs.lifestyle)
    if (action === 'detail') {
      if (!await verifyUnlock(OPENID, requestId, event.unlockToken)) return { ok: false, action, error: { code: 'UNLOCK_REQUIRED', message: '请先完成解锁', retryable: false } }
      return { ok: true, action, requestId, calculation, cities: rankedCities, disclaimer: '本工具仅供娱乐测算，不构成理财建议' }
    }
    return { ok: true, action: 'summary', requestId, calculation, cities: rankedCities.slice(0, 5), lockedCount: rankedCities.length - 5, detailLocked: true, unlockRequired: true, disclaimer: '本工具仅供娱乐测算，不构成理财建议', mode: 'mock' }
  } catch (error) { return failure(error) }
}
