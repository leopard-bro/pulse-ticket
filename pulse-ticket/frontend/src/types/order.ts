export interface SeckillResultVO {
  orderNo: string
  status: string
  message: string
}

export interface OrderVO {
  orderNo: string
  spotId: number
  spotName: string
  slotId: number
  playDate: string | null
  timeSlot: number | null
  timeSlotLabel: string
  visitorId: number
  visitorName: string
  payAmount: number
  status: number
  statusLabel: string
  expireAt: string
  createdAt: string
  paidAt: string | null
  closedAt: string | null
  virtualTourEnabled?: boolean
}

export interface PaymentCashierVO {
  payNo: string
  orderNo: string
  channel: 'MOCK_ALIPAY' | 'MOCK_WECHAT'
  amount: number
  expireAt: string
  mockThirdPartyTradeNo: string
  mockCallbackStatus: string
  mockCallbackSignature: string
}

export interface ETicketVO {
  ticketCode: string
  orderNo: string
  spotId: number
  spotName: string
  slotId: number
  visitorName: string
  idCardMasked: string
  playDate: string
  timeSlot: number
  timeSlotLabel: string
  ticketStatus: number
  ticketStatusLabel: string
  checkedInAt: string | null
  checkedInBy: string
  createdAt: string
  virtualTourEnabled?: boolean
}
