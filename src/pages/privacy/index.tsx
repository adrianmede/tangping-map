import { Text, View } from '@tarojs/components'
import { Disclaimer } from '../../components/Disclaimer'

export default function PrivacyPage() {
  return <View className='page'><Text className='page-title'>隐私政策</Text><View className='section'><Text className='body-text'>我们只在完成存款测算、保存本地历史、云函数限流和发放解锁权益所需范围内处理数据。测算记录默认保存在当前设备。调用云函数时，微信云开发会提供 openid，用于限流、会员权益和解锁凭证绑定。</Text><Text className='body-text'>本工具不读取通讯录或相册，也不出售个人信息。模拟支付模式不会向支付平台发起真实扣款。正式支付只由云函数按微信服务端 query_order 结果确认订单状态和金额后发放权益。</Text><Text className='body-text'>当前版本是开发测试版本，维护者为 GitHub 项目 `adrianmede`。隐私请求和客服问题可通过项目仓库 issue 提交，由维护者记录和处理。正式认证主体信息会在上线前补充。</Text><Text className='body-text'>你可以在“我的”页面清除本地历史记录。云端限流记录和会员权益记录按业务需要保存，过期权益不再用于解锁。</Text></View><Disclaimer /></View>
}
