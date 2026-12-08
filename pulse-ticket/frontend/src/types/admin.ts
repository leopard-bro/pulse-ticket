export interface DashboardOverviewVO {
  activeSpotCount: number
  totalOrders: number
  unpaidOrders: number
  paidOrders: number
  checkedInOrders: number
  refundedOrders: number
  closedOrders: number
  outboxPending: number
  outboxConfirmed: number
  outboxFailed: number
}

export interface StockReconcileLog {
  id: number
  slotId: number
  totalStock: number
  mysqlAvailable: number
  redisAvailable: number | null
  activeOrderCount: number
  consistent: number
  detail: string
  operator: string
  createdAt: string
}

export interface LocalMessage {
  msgId: string
  bizType: string
  exchangeName: string
  routingKey: string
  payloadJson: string
  status: number
  retryCount: number
  nextRetryTime: string
  errorReason: string
  createdAt: string
}

export interface HealthStatusVO {
  status: string
  components: {
    mysql: string
    redis: string
    rabbitmq: string
  }
}
