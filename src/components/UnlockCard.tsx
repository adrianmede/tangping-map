import { Button, Text, View } from '@tarojs/components'

export function UnlockCard({ onUnlock, price = '2.9' }: { onUnlock: () => void; price?: string }) {
  return (
    <View className='unlock-card'>
      <Text className='section-title'>查看全部地点</Text>
      <Text className='body-text muted'>阶段二使用模拟支付。解锁后由云函数校验凭证，再下发剩余城市、县城、乡镇和农村地点。</Text>
      <Button className='button' onClick={onUnlock}>模拟解锁 ¥{price}</Button>
    </View>
  )
}
