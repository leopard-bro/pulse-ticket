import http, { unwrap } from './http'
import type {
  AuthTokenVO,
  CommentLikeToggleVO,
  DashboardOverviewVO,
  ETicketVO,
  HealthStatusVO,
  LocalMessage,
  OrderVO,
  PageResultVO,
  PaymentCashierVO,
  SeckillResultVO,
  SlotAvailabilityVO,
  SpotCommentPageVO,
  SpotCommentVO,
  SpotDetailVO,
  SpotLikeToggleVO,
  StockReconcileLog,
  UserProfile,
  VirtualTourAccessVO,
  VisitorVO
} from '@/types/api'

export const authApi = {
  login: (payload: { username: string; password: string }) =>
    unwrap<AuthTokenVO>(http.post('/auth/login', payload)),
  register: (payload: {
    username: string
    password: string
    nickname?: string
    phone?: string
    realName?: string
    idCard?: string
  }) => unwrap<AuthTokenVO>(http.post('/auth/register', payload)),
  me: () => unwrap<UserProfile>(http.get('/auth/me'))
}

export const visitorApi = {
  list: () => unwrap<VisitorVO[]>(http.get('/visitors')),
  create: (payload: { realName: string; idCard: string; phone?: string; isDefault?: boolean }) =>
    unwrap<VisitorVO>(http.post('/visitors', payload)),
  update: (
    visitorId: number,
    payload: { realName: string; idCard?: string; phone?: string; isDefault?: boolean }
  ) => unwrap<VisitorVO>(http.put(`/visitors/${visitorId}`, payload)),
  setDefault: (visitorId: number) => unwrap<void>(http.put(`/visitors/${visitorId}/default`)),
  remove: (visitorId: number) => unwrap<void>(http.delete(`/visitors/${visitorId}`))
}

export const spotApi = {
  list: (params?: { city?: string; keyword?: string }) =>
    unwrap<SpotDetailVO[]>(http.get('/spots', { params })),
  detail: (spotId: number) => unwrap<SpotDetailVO>(http.get(`/spots/${spotId}`)),
  slots: (spotId: number, params?: { startDate?: string; endDate?: string }) =>
    unwrap<SlotAvailabilityVO[]>(http.get(`/spots/${spotId}/slots`, { params }))
}

export const spotInteractionApi = {
  toggleSpotLike: (spotId: number) =>
    unwrap<SpotLikeToggleVO>(http.post(`/spots/${spotId}/like`)),
  listComments: (spotId: number, params?: { sort?: 'latest' | 'hot'; page?: number; size?: number }) =>
    unwrap<SpotCommentPageVO>(http.get(`/spots/${spotId}/comments`, { params })),
  createComment: (
    spotId: number,
    payload: { parentId?: number; replyToUserId?: number; rating?: number; content: string }
  ) => unwrap<SpotCommentVO>(http.post(`/spots/${spotId}/comments`, payload)),
  deleteComment: (spotId: number, commentId: number) =>
    unwrap<void>(http.delete(`/spots/${spotId}/comments/${commentId}`)),
  toggleCommentLike: (spotId: number, commentId: number) =>
    unwrap<CommentLikeToggleVO>(http.post(`/spots/${spotId}/comments/${commentId}/like`))
}

export const orderApi = {
  seckill: (payload: { spotId?: number; slotId?: number; visitorId?: number }) =>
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
    unwrap<ETicketVO[]>(http.get('/tickets/my', { params: status !== undefined ? { status } : {} })),
  inspect: (ticketCode: string) =>
    unwrap<ETicketVO>(http.get(`/admin/tickets/${encodeURIComponent(ticketCode)}`)),
  checkIn: (ticketCode: string) =>
    unwrap<ETicketVO>(http.post(`/admin/tickets/${encodeURIComponent(ticketCode)}/check-in`))
}

export const virtualTourApi = {
  getAccess: (spotId: number) =>
    unwrap<VirtualTourAccessVO>(http.get(`/spots/${spotId}/virtual-tour/access`))
}

export const adminApi = {
  health: () => unwrap<HealthStatusVO>(http.get('/health')),
  overview: () => unwrap<DashboardOverviewVO>(http.get('/admin/dashboard/overview')),
  listAllSpots: () => unwrap<SpotDetailVO[]>(http.get('/admin/spots')),
  listPassPools: () => unwrap<SpotDetailVO[]>(http.get('/admin/pass-pools')),
  updatePassPool: (
    spotId: number,
    payload: { totalStock: number; price: number; saleStartTime?: string; saleStatus?: number }
  ) => unwrap<SpotDetailVO>(http.put(`/admin/spots/${spotId}/pass-pool`, payload)),
  createSpot: (payload: Record<string, unknown>) =>
    unwrap<SpotDetailVO>(http.post('/admin/spots', payload)),
  batchScheduleSlots: (payload: {
    spotId: number
    startDate: string
    endDate: string
    totalStock: number
    price?: number
    saleStartTime?: string
    autoWarmup?: boolean
  }) => unwrap<{ createdCount: number }>(http.post('/admin/slots/batch', payload)),
  warmupSlot: (slotId: number) =>
    unwrap<{ slotId: number; warmedStock: number }>(http.post(`/admin/slots/${slotId}/warmup`)),
  reconcileSlot: (slotId: number) =>
    unwrap<StockReconcileLog>(http.post(`/admin/reconcile/slots/${slotId}`)),
  reconcileLogs: (slotId?: number) =>
    unwrap<StockReconcileLog[]>(http.get('/admin/reconcile/logs', { params: slotId ? { slotId } : {} })),
  outboxMessages: (status?: number) =>
    unwrap<LocalMessage[]>(http.get('/admin/outbox/messages', { params: status !== undefined ? { status } : {} })),
  retryOutbox: (msgId: string) =>
    unwrap<{ msgId: string; dispatched: boolean }>(http.post(`/admin/outbox/messages/${encodeURIComponent(msgId)}/retry`))
}
