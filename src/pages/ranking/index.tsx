import { Text, View } from '@tarojs/components'
import { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { Disclaimer } from '../../components/Disclaimer'
import { CityResult } from '../../lib/cloud'
import { getLatest } from '../../lib/storage'

export default function RankingPage() {
  const [cities, setCities] = useState<CityResult[]>([])
  const [budget, setBudget] = useState(0)
  useDidShow(() => { const latest = getLatest(); setCities(latest?.cities || []); setBudget(latest?.monthlyBudget || 0) })
  return (
    <View className='page'>
      <Text className='page-title'>城市榜</Text>
      <Text className='page-subtitle'>{budget ? `按每月 ${Math.round(budget).toLocaleString()} 元预算排序` : '先在测算页提交一组数据'}</Text>
      <View className='section'>
        {cities.length === 0 && <Text className='body-text muted'>还没有测算记录，完成一次测算后这里会显示前 5 名或已解锁的全部地点。</Text>}
        {cities.map((city, index) => <View className='city-row' key={city.name}><Text className='city-rank'>{index + 1}</Text><View><Text>{city.name} · {city.country}</Text><Text className='body-text muted'>{city.tier || '生活档位'} · {city.status} · 估算 {city.monthlyCost.toLocaleString()} 元/月</Text>{city.breakdown && <Text className='body-text muted'>房租 {city.breakdown.rent.toLocaleString()} · 吃饭 {city.breakdown.food.toLocaleString()} · 交通 {city.breakdown.transport.toLocaleString()} · 医疗 {city.breakdown.medical.toLocaleString()}</Text>}<Text className='body-text muted'>{city.feature || city.estimateNote}</Text></View></View>)}
      </View>
      <Disclaimer />
    </View>
  )
}
