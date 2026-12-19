import { Button, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { Disclaimer } from '../../components/Disclaimer'
import { clearUserData, getHistory, TangpingRecord } from '../../lib/storage'

export default function MePage() {
  const [history, setHistory] = useState<TangpingRecord[]>([])
  useDidShow(() => setHistory(getHistory()))
  const clear = () => { clearUserData(); setHistory([]); Taro.showToast({ title: '本地记录已清除', icon: 'success' }) }
  const openLegal = (path: string) => Taro.navigateTo({ url: path })
  return (
    <View className='page'>
      <Text className='page-title'>我的</Text>
      <Text className='page-subtitle'>测算记录只保存在当前设备，可随时清除。</Text>
      <View className='section'>
        <Text className='section-title'>历史测算</Text>
        {history.length === 0 && <Text className='body-text muted'>暂无记录。</Text>}
        {history.map((item) => <View className='history-row' key={item.id}><Text>{new Date(item.createdAt).toLocaleString()}</Text><Text className='gold'>每月约 {Math.round(item.monthlyBudget).toLocaleString()} 元 · {item.unlocked ? '已解锁' : '前5免费'}</Text></View>)}
        <Button className='button secondary' onClick={clear}>清除本地数据</Button>
        <Button className='button secondary' onClick={() => openLegal('/pages/privacy/index')}>隐私政策</Button>
        <Button className='button secondary' onClick={() => openLegal('/pages/agreement/index')}>用户协议</Button>
      </View>
      <Disclaimer />
    </View>
  )
}
