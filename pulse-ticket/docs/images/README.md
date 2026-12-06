# 界面截图与演示动图目录

本目录存放项目根目录及 `pulse-ticket/README.md` 引用的真实运行界面截图与全流程演示动图：

| 文件名 | 对应页面 / 场景 | 说明 |
|---|---|---|
| `demo-flow.gif` | 完整闭环演示动图（约 26 秒） | 演示“文旅大厅 → 分时抢票排队 → 模拟收银台 HMAC 回调出票 → 电子票二维码 → 闸机核销 → 运营大盘与双向对账”完整闭环 |
| `portal-seckill.png` | 游客端 · 分时抢票 (`/spots/1`) | 展示 7 日场次日历、余票进度条、实名出行人选择与评价区 |
| `cashier.png` | 模拟收银台 (`/cashier/:orderNo`) | 展示 15 分钟支付倒计时、模拟支付宝/微信渠道与 HMAC-SHA256 回调验签说明 |
| `eticket-qr.png` | 电子票夹与入园二维码 (`/tickets`) | 展示前端实时生成的实名二维码、`PT...` 闸机核销码及核销状态 |
| `admin-dashboard.png` | 运营监控大盘 (`/admin`) | 展示 MySQL / Redis / RabbitMQ 实时健康度、百万级订单生命周期分布与 Outbox 确认数 |
| `admin-reconcile.png` | 双向对账与 Outbox 监控 (`/admin/monitor`) | 展示 Redis ↔ MySQL 三方守恒对账日志（`consistent=1`）与本地消息表记录 |
