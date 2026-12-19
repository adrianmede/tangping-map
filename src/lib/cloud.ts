import Taro from '@tarojs/taro'
import { calculateMonthlyBudget, TangpingInputs } from './calculator'

export type CityResult = { name: string; country: string; monthlyCost: number; status: '躺得起' | '勉强' | '躺不起'; estimateNote: string }
export type MapResponse = {
  ok: boolean
  action: 'summary' | 'unlock' | 'detail'
  requestId?: string
  calculation?: { monthlyBudget: number; horizonMonths: number; formula: string }
  cities?: CityResult[]
  lockedCount?: number
  unlockToken?: string
  detailLocked?: boolean
  unlockRequired?: boolean
  error?: { code: string; message: string }
}

const mockCities: Omit<CityResult, 'status'>[] = [
  { name: '鹤岗', country: '中国', monthlyCost: 2200, estimateNote: '国内小城单人基础生活估算' },
  { name: '阜新', country: '中国', monthlyCost: 2300, estimateNote: '国内小城单人基础生活估算' },
  { name: '个旧', country: '中国', monthlyCost: 2500, estimateNote: '国内小城单人基础生活估算' },
  { name: '攀枝花', country: '中国', monthlyCost: 2900, estimateNote: '国内二线周边单人生活估算' },
  { name: '玉溪', country: '中国', monthlyCost: 3100, estimateNote: '国内二线周边单人生活估算' },
  { name: '大理', country: '中国', monthlyCost: 3800, estimateNote: '旅游城市淡季单人生活估算' },
  { name: '成都', country: '中国', monthlyCost: 4200, estimateNote: '国内省会单人生活估算' },
  { name: '长沙', country: '中国', monthlyCost: 4300, estimateNote: '国内省会单人生活估算' },
  { name: '重庆', country: '中国', monthlyCost: 4400, estimateNote: '国内直辖市单人生活估算' },
  { name: '西安', country: '中国', monthlyCost: 4500, estimateNote: '国内省会单人生活估算' },
  { name: '清迈', country: '泰国', monthlyCost: 5200, estimateNote: '海外基础生活估算，不含签证医疗汇率风险' },
  { name: '岘港', country: '越南', monthlyCost: 5000, estimateNote: '海外基础生活估算，不含签证医疗汇率风险' },
  { name: '巴厘岛', country: '印度尼西亚', monthlyCost: 6800, estimateNote: '海外基础生活估算，不含签证医疗汇率风险' },
  { name: '深圳', country: '中国', monthlyCost: 7200, estimateNote: '国内一线城市单人生活估算' },
  { name: '上海', country: '中国', monthlyCost: 7800, estimateNote: '国内一线城市单人生活估算' },
  { name: '北京', country: '中国', monthlyCost: 8000, estimateNote: '国内一线城市单人生活估算' },
]

function rankCities(monthlyBudget: number, lifestyle: TangpingInputs['lifestyle']): CityResult[] {
  const multiplier = lifestyle === '节俭' ? 0.85 : lifestyle === '宽裕' ? 1.25 : 1
  return mockCities.map((city) => ({
    ...city,
    monthlyCost: Math.round(city.monthlyCost * multiplier),
    status: monthlyBudget >= city.monthlyCost * multiplier ? '躺得起' : monthlyBudget >= city.monthlyCost * multiplier * 0.85 ? '勉强' : '躺不起',
  }))
}

export function initCloud() {
  if (typeof wx !== 'undefined' && wx.cloud) {
    wx.cloud.init({ env: CLOUD_ENV_ID || process.env.TARO_APP_CLOUD_ENV_ID || undefined, traceUser: true })
  }
}

export async function tangpingMap(data: Record<string, unknown>) {
  if (Taro.getEnv() === Taro.ENV_TYPE.WEAPP && typeof wx !== 'undefined' && wx.cloud) {
    const response = await wx.cloud.callFunction({ name: 'tangpingMap', data })
    return response.result as MapResponse
  }

  const action = (data.action || 'summary') as MapResponse['action']
  if (action === 'unlock') return { ok: true, action, requestId: String(data.requestId || ''), unlockToken: `mock-${Date.now()}` } as MapResponse
  const inputs = (data.inputs || { savingsWan: 0, age: 85, monthlyPension: 0, annualReturn: 0, lifestyle: '舒适' }) as TangpingInputs
  const calculation = calculateMonthlyBudget(inputs)
  const cities = rankCities(calculation.monthlyBudget, inputs.lifestyle)
  if (action === 'detail') {
    if (!data.unlockToken) return { ok: false, action, error: { code: 'UNLOCK_REQUIRED', message: '请先完成模拟解锁' } } as MapResponse
    return { ok: true, action, requestId: String(data.requestId || ''), calculation: { monthlyBudget: calculation.monthlyBudget, horizonMonths: calculation.horizonMonths, formula: '养老金 + 本金按年金公式摊还（活到85岁）' }, cities } as MapResponse
  }
  return { ok: true, action: 'summary', requestId: String(data.requestId || `mock-${Date.now()}`), calculation: { monthlyBudget: calculation.monthlyBudget, horizonMonths: calculation.horizonMonths, formula: '养老金 + 本金按年金公式摊还（活到85岁）' }, cities: cities.slice(0, 5), lockedCount: 11, detailLocked: true, unlockRequired: true } as MapResponse
}

export async function health() {
  if (Taro.getEnv() === Taro.ENV_TYPE.WEAPP && typeof wx !== 'undefined' && wx.cloud) {
    const response = await wx.cloud.callFunction({ name: 'health', data: {} })
    return response.result as { ok: boolean }
  }
  return { ok: true, function: 'health', mode: 'mock' }
}
