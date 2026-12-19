export type Lifestyle = '节俭' | '舒适' | '宽裕'

export type TangpingInputs = {
  savingsWan: number
  age: number
  monthlyPension: number
  annualReturn: number
  lifestyle: Lifestyle
}

export type Calculation = TangpingInputs & {
  principal: number
  horizonMonths: number
  monthlyBudget: number
  monthlyDrawdown: number
}

export function calculateMonthlyBudget(input: TangpingInputs): Calculation {
  const savingsWan = Math.max(0, Number(input.savingsWan) || 0)
  const age = Math.min(120, Math.max(0, Number(input.age) || 0))
  const monthlyPension = Math.max(0, Number(input.monthlyPension) || 0)
  const annualReturn = Math.max(0, Number(input.annualReturn) || 0)
  const principal = savingsWan * 10000
  const horizonMonths = Math.max(0, Math.round((85 - age) * 12))
  const monthlyRate = annualReturn / 100 / 12

  let monthlyDrawdown = 0
  if (horizonMonths === 0) {
    monthlyDrawdown = principal * monthlyRate
  } else if (monthlyRate === 0) {
    monthlyDrawdown = principal / horizonMonths
  } else {
    const discount = 1 - (1 + monthlyRate) ** -horizonMonths
    monthlyDrawdown = discount > 0 ? principal * monthlyRate / discount : principal / horizonMonths
  }

  return {
    savingsWan,
    age,
    monthlyPension,
    annualReturn,
    lifestyle: input.lifestyle,
    principal,
    horizonMonths,
    monthlyDrawdown,
    monthlyBudget: Math.max(0, monthlyPension + monthlyDrawdown),
  }
}

export function validateInputs(input: Partial<TangpingInputs>) {
  const values = [input.savingsWan, input.age, input.monthlyPension, input.annualReturn]
  if (values.some((value) => value === undefined || value === null || String(value).trim() === '' || !Number.isFinite(Number(value)))) {
    return '请把四项数字都填完整'
  }
  if (Number(input.savingsWan) < 0 || Number(input.age) < 0 || Number(input.monthlyPension) < 0 || Number(input.annualReturn) < 0) {
    return '数字不能为负数'
  }
  if (Number(input.age) > 120 || Number(input.savingsWan) > 100000 || Number(input.monthlyPension) > 1000000 || Number(input.annualReturn) > 100) return '请输入合理范围内的数字'
  if (!input.lifestyle) return '请选择生活档位'
  return ''
}
