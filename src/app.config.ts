export default {
  pages: [
    'pages/home/index',
    'pages/ranking/index',
    'pages/share/index',
    'pages/me/index',
    'pages/privacy/index',
    'pages/agreement/index',
  ],
  window: {
    navigationBarTitleText: '存款躺平地图',
    navigationBarBackgroundColor: '#17252a',
    navigationBarTextStyle: 'white',
    backgroundColor: '#0d1719',
    backgroundTextStyle: 'light',
  },
  tabBar: {
    color: '#93a7a3',
    selectedColor: '#e8c477',
    backgroundColor: '#17252a',
    borderStyle: 'black',
    list: [
      { pagePath: 'pages/home/index', text: '测算' },
      { pagePath: 'pages/ranking/index', text: '城市榜' },
      { pagePath: 'pages/share/index', text: '分享卡' },
      { pagePath: 'pages/me/index', text: '我的' },
    ],
  },
}
