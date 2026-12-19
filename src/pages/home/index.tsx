import { Button, Input, Picker, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { Disclaimer } from '../../components/Disclaimer'
import { Loading } from '../../components/Loading'
import { UnlockCard } from '../../components/UnlockCard'
import { calculateMonthlyBudget, Lifestyle, TangpingInputs, validateInputs } from '../../lib/calculator'
import { MapResponse, requestVirtualPayment, tangpingMap, unlockPlans } from '../../lib/cloud'
import { getLatest, getUnlock, saveLatest, saveUnlock, updateLatest } from '../../lib/storage'

const lifestyles: Lifestyle[] = ['节俭', '舒适', '宽裕']

export default function HomePage() {
  const [values, setValues] = useState<TangpingInputs>({ savingsWan: 100, age: 45, monthlyPension: 3000, annualReturn: 2, lifestyle: '舒适' })
  const [result, setResult] = useState<MapResponse | null>(null)
  const [requestId, setRequestId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedPlan, setSelectedPlan] = useState<'single' | 'half_year'>('single')

  useDidShow(() => { const latest = getLatest(); if (latest) setValues(latest.inputs) })
  const update = (patch: Partial<TangpingInputs>) => setValues((current) => ({ ...current, ...patch }))

  const calculate = async () => {
    const message = validateInputs(values)
    if (message) { setError(message); return }
    setLoading(true); setError('')
    try {
      const request = `map-${Date.now()}`
      const response = await tangpingMap({ action: 'summary', requestId: request, inputs: values })
      setResult(response); setRequestId(response.requestId || request)
      if (response.calculation && response.cities) saveLatest({ id: response.requestId || request, createdAt: new Date().toISOString(), inputs: values, monthlyBudget: response.calculation.monthlyBudget, cities: response.cities, unlocked: Boolean(response.memberActive) })
    } catch { setError('暂时无法完成测算，请稍后重试') } finally { setLoading(false) }
  }

  const unlock = async () => {
    if (!requestId || !result) return
    setLoading(true)
    try {
      let paymentCallback: Record<string, unknown> | undefined
      if (MOCK_PAYMENT === '0') {
        const login = await Taro.login()
        const order = await tangpingMap({ action: 'paymentOrder', requestId, plan: selectedPlan, loginCode: login.code })
        if (!order.ok || !order.paymentOrder) throw new Error(order.error?.message || '微信虚拟支付尚未配置')
        const paymentResult = await requestVirtualPayment(order.paymentOrder)
        const cloudPlan = order.plan || unlockPlans.find((item) => item.plan === selectedPlan) || unlockPlans[0]
        paymentCallback = { ...paymentResult, orderId: order.paymentOrder.orderId, productId: cloudPlan.productId, plan: cloudPlan.plan, amountFen: cloudPlan.priceFen, transactionId: paymentResult.transactionId || paymentResult.transaction_id || paymentResult.orderId || '' }
      }
      const issued = await tangpingMap({ action: MOCK_PAYMENT === '0' ? 'paymentQuery' : 'unlock', requestId, plan: selectedPlan, paymentQuery: paymentCallback, paymentCallback })
      if (!issued.unlockToken) throw new Error('unlock failed')
      saveUnlock(requestId, issued.unlockToken)
      const detail = await tangpingMap({ action: 'detail', requestId, unlockToken: issued.unlockToken, inputs: values })
      setResult(detail); updateLatest(detail)
    } catch (cause) { setError(cause instanceof Error ? cause.message : '支付或解锁失败，请稍后再试') } finally { setLoading(false) }
  }

  const savedToken = requestId && getUnlock(requestId)
  const computed = result?.calculation || (result ? calculateMonthlyBudget(values) : null)
  const plans = result?.plans || unlockPlans

  return (
    <View className='page'>
      <Text className='page-title'>存款躺平地图</Text>
      <Text className='page-subtitle'>算算每月能花多少，再看看哪里更适合慢下来。</Text>
      <View className='section'>
        <Text className='section-title'>你的基础信息</Text>
        <Input className='input' type='digit' value={String(values.savingsWan)} onInput={(event) => update({ savingsWan: Number(event.detail.value) })} placeholder='存款，单位：万元' />
        <Input className='input' type='number' value={String(values.age)} onInput={(event) => update({ age: Number(event.detail.value) })} placeholder='当前年龄' />
        <Input className='input' type='digit' value={String(values.monthlyPension)} onInput={(event) => update({ monthlyPension: Number(event.detail.value) })} placeholder='月养老金，单位：元' />
        <Input className='input' type='digit' value={String(values.annualReturn)} onInput={(event) => update({ annualReturn: Number(event.detail.value) })} placeholder='年化收益率，例如 2' />
        <Picker mode='selector' range={lifestyles} value={lifestyles.indexOf(values.lifestyle)} onChange={(event) => update({ lifestyle: lifestyles[Number(event.detail.value)] })}>
          <View className='input'><Text>生活档位 · {values.lifestyle}</Text></View>
        </Picker>
        <Button className='button' onClick={calculate}>开始测算</Button>
      </View>
      {loading && <Loading label='正在计算你的躺平额度……' />}
      {error && <View className='error-box'><Text>{error}</Text></View>}
      {result?.ok && computed && !loading && (
        <View className='section'>
          <Text className='section-title'>测算结果</Text>
          <Text className='body-text'>每月可花约 <Text className='gold'>{Math.round(computed.monthlyBudget).toLocaleString()} 元</Text></Text>
          <Text className='body-text muted'>按活到 85 岁口径，剩余 {Math.max(0, Math.round(computed.horizonMonths / 12))} 年。公式为养老金加本金按月摊还，收益率按月复利。</Text>
          <Text className='section-title'>{result.memberActive || savedToken ? '全部结果' : '前 5 个结果'}</Text>
          {(result.cities || []).map((city) => <View className='city-row' key={city.name}><View><Text>{city.name} · {city.country}</Text><Text className='body-text muted'>{city.tier || '生活档位'} · {city.feature || city.estimateNote}</Text>{city.breakdown && <Text className='body-text muted'>房租 {city.breakdown.rent.toLocaleString()} · 吃饭 {city.breakdown.food.toLocaleString()} · 交通 {city.breakdown.transport.toLocaleString()} · 医疗 {city.breakdown.medical.toLocaleString()}</Text>}</View><Text className={city.status === '躺得起' ? 'gold' : 'muted'}>{city.status} · 约 {city.monthlyCost.toLocaleString()} 元/月</Text></View>)}
          {!savedToken && result.detailLocked && <View><View className='plan-row'>{plans.map((plan) => <View key={plan.plan} className={selectedPlan === plan.plan ? 'plan-card selected' : 'plan-card'} onClick={() => setSelectedPlan(plan.plan)}><Text className='section-title'>{plan.title}</Text><Text className='body-text gold'>¥{(plan.priceFen / 100).toFixed(1)}</Text><Text className='body-text muted'>{plan.durationDays ? `${plan.durationDays} 天有效` : '本次永久有效'}</Text></View>)}</View><UnlockCard onUnlock={unlock} price={selectedPlan === 'half_year' ? '19.9' : '2.9'} /></View>}
          {result.memberActive && <Text className='body-text gold'>半年会员有效期内，已开放全部地点</Text>}
          {savedToken && result.cities && result.cities.length > 5 && <Text className='body-text gold'>已解锁全部 {result.cities.length} 个地点</Text>}
        </View>
      )}
      <Disclaimer />
    </View>
  )
}
