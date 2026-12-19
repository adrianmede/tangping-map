import { Text, View } from '@tarojs/components'
import { Disclaimer } from '../../components/Disclaimer'

export default function PrivacyPage() {
  return <View className='page'><Text className='page-title'>隐私政策</Text><View className='section'><Text className='body-text'>我们只在完成测算、保存本地历史和云函数限流所需范围内处理数据。测算记录默认保存在当前设备。调用云函数时，微信云开发会提供 openid 用于限流和解锁凭证绑定。</Text><Text className='body-text'>阶段一不接入真实支付，不上传通讯录，不出售个人信息。手相图片仅用于当前识别流程，云函数处理后会尝试删除临时文件。</Text><Text className='body-text'>你可以在“我的”页面清除本地历史记录。需要删除云端记录或咨询隐私事项，可通过项目维护者公布的联系方式联系处理。</Text></View><Disclaimer /></View>
}
