export interface ApiResult<T> {
  code: number
  message: string
  data: T
  traceId?: string
  timestamp: number
}

export interface PageResultVO<T> {
  total: number
  page: number
  size: number
  nextCursor?: string | null
  hasMore?: boolean
  records: T[]
}
