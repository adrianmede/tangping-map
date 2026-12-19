const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, traceUser: true })

exports.main = async () => ({
  ok: true,
  function: 'health',
  mode: process.env.MOCK_MODE === '0' ? 'provider-ready' : 'mock',
  timestamp: new Date().toISOString(),
})
