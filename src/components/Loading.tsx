import { Text, View } from '@tarojs/components'

export function Loading({ label = '正在准备内容……' }: { label?: string }) {
  return (
    <View className='loading'>
      <View className='loading-dot' />
      <Text>{label}</Text>
    </View>
  )
}
