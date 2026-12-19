import { Button, Canvas, Image, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { Disclaimer } from '../../components/Disclaimer'
import { getLatest } from '../../lib/storage'

export default function SharePage() {
  const [record, setRecord] = useState(() => getLatest())
  const [imagePath, setImagePath] = useState('')
  useDidShow(() => setRecord(getLatest()))

  const makeCard = async () => {
    if (!record) { Taro.showToast({ title: '先完成一次测算', icon: 'none' }); return }
    try {
      const context = Taro.createCanvasContext('tangping-share')
      context.setFillStyle('#16272b'); context.fillRect(0, 0, 620, 900)
      context.setFillStyle('#f4dda8'); context.setFontSize(34); context.fillText('存款躺平地图', 48, 80)
      context.setFillStyle('#f4f7f3'); context.setFontSize(26); context.fillText(`每月可花约 ${Math.round(record.monthlyBudget).toLocaleString()} 元`, 48, 145)
      context.setFillStyle('#a7b8b2'); context.setFontSize(22); context.fillText('娱乐测算 · 成本为估算 · 非理财建议', 48, 190)
      record.cities.slice(0, 5).forEach((city, index) => { context.setFillStyle('#f4f7f3'); context.fillText(`${index + 1}. ${city.name}  ${city.status}`, 48, 270 + index * 64) })
      context.draw(false, async () => {
        const output = await Taro.canvasToTempFilePath({ canvasId: 'tangping-share', width: 620, height: 900 })
        setImagePath(output.tempFilePath)
        Taro.showToast({ title: '分享卡已生成', icon: 'success' })
      })
    } catch { Taro.showToast({ title: '当前环境暂不支持图片生成', icon: 'none' }) }
  }

  const save = async () => {
    if (!imagePath) return
    try { await Taro.saveImageToPhotosAlbum({ filePath: imagePath }); Taro.showToast({ title: '已保存到相册', icon: 'success' }) } catch { Taro.showToast({ title: '保存失败，请检查相册权限', icon: 'none' }) }
  }

  return (
    <View className='page'>
      <Text className='page-title'>分享卡</Text>
      <Text className='page-subtitle'>生成一张结果图，方便保存或发给朋友。</Text>
      <Canvas canvasId='tangping-share' className='share-canvas' />
      {record ? <View className='section'><Text className='section-title'>当前结果</Text><Text className='body-text'>每月可花约 {Math.round(record.monthlyBudget).toLocaleString()} 元</Text><Button className='button' onClick={makeCard}>生成结果图片</Button>{imagePath && <Image className='share-image' src={imagePath} mode='widthFix' />} {imagePath && <Button className='button secondary' onClick={save}>保存到相册</Button>}</View> : <View className='section'><Text className='body-text muted'>完成一次测算后再生成分享卡。</Text></View>}
      <Disclaimer />
    </View>
  )
}
