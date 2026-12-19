import Taro from '@tarojs/taro'
import { calculateMonthlyBudget, TangpingInputs } from './calculator'

export type CityResult = { name: string; country: string; monthlyCost: number; status: '躺得起' | '勉强' | '躺不起'; estimateNote: string; tier?: string; feature?: string; breakdown?: { rent: number; food: number; transport: number; medical: number } }
export type UnlockPlan = { plan: 'single' | 'half_year'; productId: string; priceFen: number; durationDays: number | null; title: string; benefits: string[] }
export type VirtualPaymentOrder = { orderId?: string; signData: string; paySig: string; signature: string; mode?: string; zoneId?: string; productId?: string; goodsPrice?: number; goodsCount?: number }
export type MapResponse = { ok: boolean; action: 'summary' | 'unlock' | 'paymentQuery' | 'detail' | 'paymentOrder'; requestId?: string; calculation?: { monthlyBudget: number; horizonMonths: number; formula: string }; cities?: CityResult[]; lockedCount?: number; unlockToken?: string; detailLocked?: boolean; unlockRequired?: boolean; memberActive?: boolean; plan?: UnlockPlan; plans?: UnlockPlan[]; paymentOrder?: VirtualPaymentOrder; error?: { code: string; message: string } }

export const unlockPlans: UnlockPlan[] = [
  { plan: 'single', productId: '', priceFen: 290, durationDays: null, title: '一次性解锁', benefits: ['当前测算的全部地点', '永久保留本次结果'] },
  { plan: 'half_year', productId: '', priceFen: 1990, durationDays: 180, title: '半年会员', benefits: ['180 天内全部地点', '每次新测算都可查看完整榜单'] },
]

function safeMockCities(monthlyBudget: number, lifestyle: TangpingInputs['lifestyle']): CityResult[] {
  const multiplier = lifestyle === '节俭' ? 0.85 : lifestyle === '宽裕' ? 1.25 : 1
  return ['示例地点A', '示例地点B', '示例地点C', '示例地点D', '示例地点E'].map((name, index) => {
    const base = [500 + index * 100, 900 + index * 130, 300 + index * 60, 500 + index * 110]
    const breakdown = { rent: Math.round(base[0] * multiplier), food: Math.round(base[1] * multiplier), transport: Math.round(base[2] * multiplier), medical: Math.round(base[3] * multiplier) }
    const monthlyCost = breakdown.rent + breakdown.food + breakdown.transport + breakdown.medical
    return { name, country: '示例', monthlyCost, tier: 'H5 演示档', feature: 'H5 演示数据，真实地点名单只由云函数返回', estimateNote: 'H5 演示数据', breakdown, status: monthlyBudget >= monthlyCost ? '躺得起' : monthlyBudget >= monthlyCost * 0.85 ? '勉强' : '躺不起' }
  })
}

export function initCloud() { if (typeof wx !== 'undefined' && wx.cloud) wx.cloud.init({ env: CLOUD_ENV_ID || process.env.TARO_APP_CLOUD_ENV_ID || undefined, traceUser: true }) }

export function requestVirtualPayment(order: VirtualPaymentOrder) {
  if (typeof wx === 'undefined' || !wx.requestVirtualPayment) return Promise.reject(new Error('当前环境不支持微信虚拟支付'))
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const request = wx.requestVirtualPayment
    if (!request) return reject(new Error('当前环境不支持微信虚拟支付'))
    const { orderId: _orderId, ...providerOrder } = order
    request({ ...providerOrder, success: resolve, fail: reject })
  })
}

export async function tangpingMap(data: Record<string, unknown>) {
  if (Taro.getEnv() === Taro.ENV_TYPE.WEAPP && typeof wx !== 'undefined' && wx.cloud) {
    const response = await wx.cloud.callFunction({ name: 'tangpingMap', data })
    return response.result as MapResponse
  }
  const action = (data.action || 'summary') as MapResponse['action']
  if (action === 'paymentOrder') return { ok: false, action, requestId: String(data.requestId || ''), error: { code: 'PAYMENT_NOT_CONFIGURED', message: 'H5 不支持微信虚拟支付，请使用微信小程序' } } as MapResponse
  if (action === 'unlock') return { ok: true, action, requestId: String(data.requestId || ''), unlockToken: `mock-${Date.now()}`, plan: unlockPlans.find((item) => item.plan === data.plan) || unlockPlans[0] } as MapResponse
  const inputs = (data.inputs || { savingsWan: 0, age: 85, monthlyPension: 0, annualReturn: 0, lifestyle: '舒适' }) as TangpingInputs
  const calculation = calculateMonthlyBudget(inputs)
  if (action === 'detail' && !data.unlockToken) return { ok: false, action, error: { code: 'UNLOCK_REQUIRED', message: '请先完成解锁' } } as MapResponse
  const cities = safeMockCities(calculation.monthlyBudget, inputs.lifestyle)
  return { ok: true, action, requestId: String(data.requestId || `mock-${Date.now()}`), calculation: { monthlyBudget: calculation.monthlyBudget, horizonMonths: calculation.horizonMonths, formula: '养老金 + 本金按年金公式摊还（活到85岁）' }, cities, plans: unlockPlans, detailLocked: action === 'summary', unlockRequired: action === 'summary' } as MapResponse
}

export async function health() { if (Taro.getEnv() === Taro.ENV_TYPE.WEAPP && typeof wx !== 'undefined' && wx.cloud) { const response = await wx.cloud.callFunction({ name: 'health', data: {} }); return response.result as { ok: boolean } }; return { ok: true, function: 'health', mode: 'mock' } }
