import type { UserRole } from './auth'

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
