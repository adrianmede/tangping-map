# 存款躺平地图

微信小程序工具，输入存款、年龄、养老金和年化收益率，计算每月可花金额，并查看 30+ 个城市、县城、乡镇和农村地点的生活成本估算。当前版本使用微信云开发，默认开启模拟支付。

## 安装和编译

```bash
npm install
npm run typecheck
npm test
npm run build:weapp
npm run build:h5
```

构建前复制 `.env.example` 为 `.env`，填写自己的云环境 ID。云环境 ID 是编译期配置，修改后必须重新运行构建命令。

## 导入微信开发者工具

1. 在微信公众平台准备自己的小程序 AppID，并开通云开发环境。
2. 运行 `npm run build:weapp`。
3. 微信开发者工具导入仓库根目录，项目配置会把 `dist` 作为小程序根目录，把 `cloudfunctions` 作为云函数目录。
4. 在开发者工具中选择同一个云环境，上传部署 `health` 和 `tangpingMap` 两个云函数。
5. 真机预览前，在 `.env` 填好云环境 ID 并重新构建。

`touristappid` 只能查看静态页面，不能用于云开发真机流程。正式上线前仍需完成主体、备案和支付能力配置。

## 云数据库集合

先在云开发控制台创建以下集合，权限设置为“仅云函数可读写”。

- `ai_rate_limits`，保存按 openid、分钟、用户日和全局日的限流计数
- `unlock_records`，保存一次性解锁凭证和会员解锁凭证的审计记录
- `tangping_memberships`，按 openid 保存半年会员的到期时间
- `tangping_payment_orders`，保存按 openid 绑定的待支付订单和过期时间
- `tangping_payment_records`，保存已消费的支付交易号，避免回调重复发放权益

## 功能边界

- 免费结果只由云函数下发按成本排序后的前 5 个地点，解锁校验通过后才下发全部 30+ 个地点。
- 城市成本是四舍五入的估算值，配置写在云函数并标注估算口径与更新日期。
- 计算公式为养老金加本金按年金公式摊还，目标口径为活到 85 岁。年化收益率为零时改为平均摊还，年龄超过 85 岁时只计算收益和养老金。
- 分享卡使用 Canvas 生成图片，并提供保存到相册入口。
- 记录只保存到本地，清除数据会删除历史记录和模拟解锁凭证。

## 基础自测结果

自测覆盖公式、存款为零、收益率为零、年龄超过 85 岁、TypeScript 检查、weapp 构建和 H5 构建。真实云环境部署、微信开发者工具导入和真机扫码仍需在用户自己的微信环境完成。

## 付费与环境配置

当前提供两个权益档位。一次性解锁价格 2.9 元，当前测算永久有效。半年会员价格 19.9 元，有效期 180 天。真实虚拟支付需要云函数环境变量配置，产品 ID 由云函数下发，前端不内置正式商品 ID。`PRODUCT_SINGLE_ID` 和 `PRODUCT_MEMBER_ID` 只在云端配置，`MOCK_PAYMENT=1` 表示模拟支付。

城市成本由云函数 `cloudfunctions/tangpingMap/cities.js` 维护，当前包含 30+ 个城市、县城、乡镇和农村档。农村档注明自有房或自种菜假设，成本分为房租、吃饭、交通、医疗四项估算，四项之和就是页面显示的总价。免费接口只下发按成本排序后的前 5 个地点，付费接口通过解锁凭证后才下发全量。

`MOCK_PAYMENT=1` 时只允许开发测试中的模拟解锁。`MOCK_PAYMENT=0` 时，云函数必须配置商品 ID、`WX_VIRTUAL_PAYMENT_OFFER_ID`、`WX_VIRTUAL_PAYMENT_APP_KEY`、小程序 `WX_APPID` 和 `WX_APP_SECRET`。云函数按微信官方格式生成 JSON `signData`，其中包含 `offerId`、`buyQuantity`、`env`、`currencyType`、`productId`、`goodsPrice`、`outTradeNo` 和 `attach`，再按 `requestVirtualPayment&signData` 生成 `paySig`，按 `session_key` 生成 `signature`。小程序只把订单号交给 `paymentQuery`，云函数使用 `query_order` 按 `outTradeNo` 向微信服务端查单，只有官方订单状态为已支付且金额匹配时才原子消费订单。消费成功后调用 `notify_provide_goods` 发货通知，通知失败返回可重试错误，同一交易重试不会重复发放权益。access_token 由 `WX_APPID` + `WX_APP_SECRET` 自动获取并在云函数内缓存，查单和发货通知遇到失效 token 时各刷新重试一次，不再配置或依赖静态 access_token。客户端传入的状态、金额、交易号或签名不参与解锁判定。缺少配置或查单结果无效时不会发放 `unlockToken`。H5 只保留模拟模式。

半年会员保存在 `tangping_memberships`，权益键是 openid，记录包含 `expiresAt`。后续新的测算请求会按 openid 查询有效期，不把会员权益绑定到某一个 requestId。

## 隐私、协议与上架准备

小程序页面已加入隐私政策和用户协议入口。正式上架前仍需完成以下事项：

1. 注册并认证小程序主体，按主体类型准备个体户或企业资料。
2. 按实际经营地和服务内容完成备案，补充主体、负责人和域名信息。
3. 在微信公众平台申请并配置虚拟支付能力，创建与云函数环境变量对应的商品 ID、offerId 和 AppKey，并配置小程序 AppID/AppSecret 供云函数自动换取 access_token。
4. 将 `MOCK_PAYMENT` 切换为正式支付实现，补充订单、支付回调、退款和权益幂等校验。
5. 在隐私政策中补齐经认证运营主体、联系方式、第三方 SDK 和数据保存期限。当前开发版已注明 GitHub 维护者和 issue 联系入口。
6. 使用微信开发者工具完成隐私弹窗、权限申请、支付沙盒和真机验收后，再提交审核。

## 真支付沙箱联调

1. 在云函数环境变量设置 `MOCK_PAYMENT=0`、商品 ID、offerId、AppKey、`WX_APPID`、`WX_APP_SECRET` 和 `WX_VIRTUAL_PAYMENT_ENV=1`。不要设置静态 access_token。
2. 重新部署 `tangpingMap` 云函数和小程序包，在微信虚拟支付沙箱完成一笔支付。
3. 用同一个微信账号回到结果页触发 `paymentQuery`。云函数会先用 `query_order` 校验 openid、订单号、支付状态和金额，原子消费订单后发送 `notify_provide_goods`。
4. 首次发货通知失败时页面会提示稍后重试。再次点击只会重试通知，服务端按交易号幂等发放同一份权益。
5. 验收日志至少记录查单返回的 `status`、`paid_fee`、`order_id`/`wxpay_order_id`、通知响应和最终解锁结果，确认金额与商品配置一致后再切换 `WX_VIRTUAL_PAYMENT_ENV=0`。
