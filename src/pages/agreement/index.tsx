import { Text, View } from '@tarojs/components'
import { Disclaimer } from '../../components/Disclaimer'

export default function AgreementPage() {
  return <View className='page'><Text className='page-title'>用户协议</Text><View className='section'><Text className='body-text'>本工具提供存款与生活成本的娱乐测算。计算结果依赖输入和估算数据，不构成理财、投资、医疗或迁居建议。</Text><Text className='body-text'>城市成本按公开常识和阶段性假设估算，可能随租金、物价、汇率、医疗和签证政策变化。使用海外地点结果前，请自行核实当地规则。</Text><Text className='body-text'>阶段一的解锁为模拟流程。真实支付、会员权益和退款规则需在正式开通前另行配置并以小程序页面公示内容为准。</Text></View><Disclaimer /></View>
}
