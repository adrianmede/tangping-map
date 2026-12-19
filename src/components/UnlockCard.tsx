import { Button, Text, View } from '@tarojs/components'

export function UnlockCard({ onUnlock, price = '2.9' }: { onUnlock: () => void; price?: string }) {
  return (
    <View className='unlock-card'>
      <Text className='section-title'>查看全部地点</Text>
      <Text className='body-text muted'>开发测试使用模拟支付。配置微信虚拟支付后，支付成功才会由云函数校验并下发完整地点。</Text>
      <Button className='button' onClick={onUnlock}>支付并解锁 ¥{price}</Button>
    </View>
  )
}
