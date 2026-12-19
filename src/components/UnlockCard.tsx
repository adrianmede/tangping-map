import { Button, Text, View } from '@tarojs/components'

export function UnlockCard({ onUnlock }: { onUnlock: () => void }) {
  return (
    <View className='unlock-card'>
      <Text className='section-title'>查看全部 16 地</Text>
      <Text className='body-text muted'>阶段一使用模拟支付。解锁后由云函数校验凭证，再下发剩余城市数据。</Text>
      <Button className='button' onClick={onUnlock}>模拟解锁 ¥2.9</Button>
    </View>
  )
}
