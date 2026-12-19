import { PropsWithChildren } from 'react'
import Taro from '@tarojs/taro'
import { initCloud } from './lib/cloud'
import './app.scss'

function App({ children }: PropsWithChildren) {
  if (Taro.getEnv() === Taro.ENV_TYPE.WEAPP) {
    initCloud()
  }

  return children
}

export default App
