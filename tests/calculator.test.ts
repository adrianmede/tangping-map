import { describe, expect, it } from 'vitest'
import { calculateMonthlyBudget, validateInputs } from '../src/lib/calculator'
// @ts-expect-error The city catalog is a cloud-function JavaScript module.
import cities from '../cloudfunctions/tangpingMap/cities'

const base = { savingsWan: 100, age: 45, monthlyPension: 3000, annualReturn: 2, lifestyle: '舒适' as const }

describe('存款躺平计算公式', () => {
  it('所有地点的四项成本加总等于总价', () => {
    for (const city of cities) {
      expect(city.breakdown.rent + city.breakdown.food + city.breakdown.transport + city.breakdown.medical).toBe(city.monthlyCost)
    }
  })
  it('收益率为零时按剩余月数平均摊还', () => {
    const result = calculateMonthlyBudget({ ...base, annualReturn: 0 })
    expect(result.horizonMonths).toBe(480)
    expect(result.monthlyBudget).toBeCloseTo(5083.333, 2)
  })

  it('存款为零仍能使用养老金计算', () => {
    const result = calculateMonthlyBudget({ ...base, savingsWan: 0 })
    expect(result.monthlyBudget).toBe(3000)
  })

  it('年龄超过85岁不会崩溃', () => {
    const result = calculateMonthlyBudget({ ...base, age: 90 })
    expect(result.horizonMonths).toBe(0)
    expect(result.monthlyBudget).toBeGreaterThanOrEqual(3000)
  })

  it('拒绝空字符串、无限值和超出范围的输入', () => {
    expect(validateInputs({ ...base, savingsWan: '' as unknown as number })).toContain('填完整')
    expect(validateInputs({ ...base, annualReturn: Infinity })).toContain('填完整')
    expect(validateInputs({ ...base, age: 121 })).toContain('合理范围')
  })
})
