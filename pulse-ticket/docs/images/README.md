# 界面截图与演示动图存放目录

本目录用于存放项目根目录及 `pulse-ticket/README.md` 引用的界面预览图与操作动图。当前 README 中已预留对应占位表格，按以下文件名放入实际截图并在 README 中取消对应图片标签注释即可：

| 建议文件名 | 对应页面 / 场景 | 建议内容 |
|---|---|---|
| `portal-seckill.png` | 游客端景区详情与分时抢票 (`/spots/:id`) | 展示 7 日场次日历、余票进度条、实名出行人选择与排队弹窗 |
| `cashier-eticket.png` | 模拟收银台与二维码电子票 (`/cashier/:orderNo` 或 `/tickets`) | 展示支付倒计时、HMAC 回调出票后的二维码电子票卡片 |
| `admin-dashboard.png` | 运营监控大盘 (`/admin`) | 展示 MySQL / Redis / RabbitMQ 状态、订单分布与 Outbox 统计 |
| `admin-reconcile.png` | 排期预热与双向对账 (`/admin/spots` 或 `/admin/monitor`) | 展示 Redis 预热按钮与三方守恒对账日志（`consistent=1`） |
| `demo-flow.gif` | 完整闭环演示动图（约 20–30 秒） | 演示“预热 → 抢票排队 → 支付出票 → 闸机核销 / 退票回补”完整链路 |
