import http, { unwrap } from './http'
import type {
  CommentLikeToggleVO,
  SpotCommentPageVO,
  SpotCommentVO,
  SpotDetailVO,
  SpotLikeToggleVO
} from '@/types/spot'

export const spotApi = {
  list: (params?: { city?: string; keyword?: string }) =>
    unwrap<SpotDetailVO[]>(http.get('/spots', { params })),
  detail: (spotId: number) => unwrap<SpotDetailVO>(http.get(`/spots/${spotId}`))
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
