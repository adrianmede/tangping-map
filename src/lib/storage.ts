import Taro from '@tarojs/taro'
import { TangpingInputs } from './calculator'
import { CityResult, MapResponse } from './cloud'

export type TangpingRecord = { id: string; createdAt: string; inputs: TangpingInputs; monthlyBudget: number; cities: CityResult[]; unlocked: boolean }

const KEYS = { history: 'tangping_history_v1', latest: 'tangping_latest_v1', unlocks: 'tangping_unlocks_v1' } as const

function read<T>(key: string, fallback: T): T {
  try { return (Taro.getStorageSync(key) as T) || fallback } catch { return fallback }
}

export function getHistory() { return read<TangpingRecord[]>(KEYS.history, []) }
export function getLatest() { return read<TangpingRecord | null>(KEYS.latest, null) }
export function saveLatest(record: TangpingRecord) {
  Taro.setStorageSync(KEYS.latest, record)
  Taro.setStorageSync(KEYS.history, [record, ...getHistory().filter((item) => item.id !== record.id)].slice(0, 30))
}
export function updateLatest(response: MapResponse) {
  const current = getLatest()
  if (!current) return
  saveLatest({ ...current, cities: response.cities || current.cities, unlocked: response.action === 'detail' || current.unlocked })
}
export function saveUnlock(requestId: string, token: string) {
  const values = read<Record<string, string>>(KEYS.unlocks, {})
  Taro.setStorageSync(KEYS.unlocks, { ...values, [requestId]: token })
}
export function getUnlock(requestId: string) { return read<Record<string, string>>(KEYS.unlocks, {})[requestId] || '' }
export function clearUserData() { Object.values(KEYS).forEach((key) => Taro.removeStorageSync(key)) }
