import http, { unwrap } from './http'
import type { PageResultVO } from '@/types/common'
import type { ETicketVO, OrderVO, PaymentCashierVO, SeckillResultVO } from '@/types/order'

export const orderApi = {
  seckill: (payload: { spotId: number }) =>
    unwrap<SeckillResultVO>(http.post('/orders/seckill', payload)),
  pollResult: (orderNo: string) =>
    unwrap<SeckillResultVO>(http.get(`/orders/${orderNo}/result`)),
  myOrders: (params?: { status?: number; cursor?: string; page?: number; size?: number }) =>
    unwrap<PageResultVO<OrderVO>>(http.get('/orders/my', { params })),
  detail: (orderNo: string) => unwrap<OrderVO>(http.get(`/orders/${orderNo}`)),
  cancel: (orderNo: string) => unwrap<void>(http.post(`/orders/${orderNo}/cancel`))
}

export const paymentApi = {
  create: (payload: { orderNo: number | string; channel: 'MOCK_ALIPAY' | 'MOCK_WECHAT' }) =>
    unwrap<PaymentCashierVO>(http.post('/payments/create', payload)),
  mockNotify: (payload: {
    payNo: string | number
    orderNo: string | number
    channel: string
    thirdPartyTradeNo: string
    status: string
    signature: string
  }) => unwrap<ETicketVO>(http.post('/payments/mock/notify', payload))
}

export const ticketApi = {
  myTickets: (status?: number) =>
    unwrap<ETicketVO[]>(http.get('/tickets/my', { params: status !== undefined ? { status } : {} }))
}
