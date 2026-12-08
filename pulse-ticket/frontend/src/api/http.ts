import axios, { AxiosError } from 'axios'
import type { ApiResult } from '@/types/common'

const http = axios.create({
  baseURL: '/api/v1',
  timeout: 15000
})

let unauthorizedHandler: (() => void) | null = null

/**
 * Register a callback invoked when the backend returns 401 / 40100
 * so Pinia auth state and router stay synchronized with localStorage.
 */
export function setUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler
}

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('pt_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export class ApiError extends Error {
  code: number
  traceId?: string

  constructor(code: number, message: string, traceId?: string) {
    super(message)
    this.code = code
    this.traceId = traceId
  }
}

export function getErrorMessage(err: unknown, fallback = '操作失败'): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function sanitizeErrorMessage(message: string): string {
  // Strip raw Bean Validation field prefixes like "phone: 请输入有效的手机号"
  return message
    .split(/;\s*/)
    .map((part) => part.replace(/^[a-zA-Z0-9_.]+\s*:\s*/, '').trim())
    .filter(Boolean)
    .join('；')
}

export async function unwrap<T>(promise: Promise<{ data: ApiResult<T> }>): Promise<T> {
  try {
    const res = await promise
    const body = res.data
    if (body.code !== 0) {
      throw new ApiError(body.code, sanitizeErrorMessage(body.message || '请求失败'), body.traceId)
    }
    return body.data
  } catch (err) {
    if (err instanceof ApiError) {
      throw err
    }
    const axiosErr = err as AxiosError<ApiResult<unknown>>
    const respData = axiosErr.response?.data
    if (respData && typeof respData.message === 'string') {
      if (axiosErr.response?.status === 401 && respData.code === 40100) {
        if (unauthorizedHandler) {
          unauthorizedHandler()
        } else {
          localStorage.removeItem('pt_token')
          localStorage.removeItem('pt_user')
        }
      }
      throw new ApiError(
        respData.code ?? axiosErr.response?.status ?? 500,
        sanitizeErrorMessage(respData.message),
        respData.traceId
      )
    }
    throw new ApiError(500, axiosErr.message || '网络连接异常，请检查后端服务是否启动')
  }
}

export default http
