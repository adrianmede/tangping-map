import { defineConfig } from '@tarojs/cli'

export default defineConfig({
  projectName: 'tangping-map',
  date: '2026-12-19',
  designWidth: 750,
  deviceRatio: {
    640: 2.34 / 2,
    750: 1,
    828: 1.81 / 2,
  },
  sourceRoot: 'src',
  outputRoot: 'dist',
  plugins: ['@tarojs/plugin-framework-react'],
  framework: 'react',
  compiler: 'webpack5',
  defineConstants: {
    CLOUD_ENV_ID: JSON.stringify(process.env.TARO_APP_CLOUD_ENV_ID || ''),
  },
  mini: {
    postcss: {
      pxtransform: {
        enable: true,
      },
      cssModules: {
        enable: false,
      },
    },
  },
  h5: {
    publicPath: '/',
    staticDirectory: 'static',
    htmlPluginOption: { template: 'src/h5/index.html' },
  },
})
