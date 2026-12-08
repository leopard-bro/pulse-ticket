export interface ApiResult<T> {
  code: number
  message: string
  data: T
  traceId?: string
  timestamp: number
}

export type UserRole = 'USER' | 'GATE_STAFF' | 'ADMIN'

export interface UserProfile {
  id: number
  username: string
  nickname: string
  phoneMasked: string
  role: UserRole
}

export interface AuthTokenVO {
  token: string
  expiresIn: number
  user: UserProfile
}

export interface VisitorVO {
  id: number
  realName: string
  idCardMasked: string
  phoneMasked: string
  default: boolean
  createdAt?: string
}

export interface SpotDetailVO {
  id: number
  code: string
  name: string
  city: string
  address: string
  coverUrl: string
  summary: string
  openHours: string
  closedDays: string
  basePrice: number
  refundDeadlineHours: number
  status: number
  likeCount: number
  likedByMe: boolean
  commentCount: number
  avgRating: number | null
  virtualTourEnabled?: boolean
  hasValidTicket?: boolean
  passSlotId?: number | null
  totalStock?: number
  availableStock?: number
  saleStartTime?: string | null
  saleStatus?: number
  bookable?: boolean
}

export interface SpotLikeToggleVO {
  spotId: number
  liked: boolean
  likeCount: number
}

export interface CommentLikeToggleVO {
  commentId: number
  liked: boolean
  likeCount: number
}

export interface SpotCommentVO {
  id: number
  spotId: number
  userId: number
  authorNickname: string
  authorRole: UserRole | string
  parentId: number
  replyToNickname: string
  rating: number
  content: string
  verifiedVisitor: boolean
  likeCount: number
  likedByMe: boolean
  canDelete: boolean
  createdAt: string
  replies: SpotCommentVO[]
}

export interface SpotCommentPageVO {
  total: number
  totalWithReplies: number
  page: number
  size: number
  avgRating: number | null
  records: SpotCommentVO[]
}

export interface SlotAvailabilityVO {
  slotId: number
  spotId: number
  playDate: string
  timeSlot: number
  timeSlotLabel: string
  saleStartTime: string
  totalStock: number
  availableStock: number
  price: number
  saleStatus: number
  bookable: boolean
}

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

export interface PageResultVO<T> {
  total: number
  page: number
  size: number
  nextCursor?: string | null
  hasMore?: boolean
  records: T[]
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

export interface VirtualTourHotspotVO {
  id: string
  title: string
  subtitle: string
  era: string
  description: string
  markerX: number
  markerY: number
  markerZ: number
  standX: number
  standZ: number
  lookAtX: number
  lookAtY: number
  lookAtZ: number
}

export interface VirtualTourAccessVO {
  spotId: number
  spotCode: string
  spotName: string
  sceneCode: string
  sceneTitle: string
  sceneSubtitle: string
  accessMode: 'TICKET_HOLDER' | 'ADMIN_PREVIEW'
  ticketCode?: string | null
  visitorName?: string | null
  playDate?: string | null
  timeSlotLabel?: string | null
  customModelUrl?: string | null
  hotspots: VirtualTourHotspotVO[]
}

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
