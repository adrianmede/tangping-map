import { Text, View } from '@tarojs/components'
import { Disclaimer } from '../../components/Disclaimer'

export default function AgreementPage() {
  return <View className='page'><Text className='page-title'>用户协议</Text><View className='section'><Text className='body-text'>本工具提供存款与生活成本的娱乐测算。计算结果依赖输入和估算数据，不构成理财、投资、医疗或迁居建议。</Text><Text className='body-text'>城市成本按公开常识和阶段性假设估算，可能随租金、物价、汇率、医疗和签证政策变化。使用海外地点结果前，请自行核实当地规则。</Text><Text className='body-text'>开发测试模式使用模拟支付。正式配置微信虚拟支付后，会员和解锁权益只在微信服务端 query_order 确认订单已支付后发放。退款、会员有效期和客服规则以正式上线页面公示内容为准。</Text><Text className='body-text'>运营主体和客服联系方式将在正式上线前由经认证的小程序主体公布，并在本页面更新。</Text></View><Disclaimer /></View>
}
