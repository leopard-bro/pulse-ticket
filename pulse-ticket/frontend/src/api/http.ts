import axios, { AxiosError } from 'axios'
import type { ApiResult } from '@/types/api'

const http = axios.create({
  baseURL: '/api/v1',
  timeout: 15000
})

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

export async function unwrap<T>(promise: Promise<{ data: ApiResult<T> }>): Promise<T> {
  try {
    const res = await promise
    const body = res.data
    if (body.code !== 0) {
      throw new ApiError(body.code, body.message || '请求失败', body.traceId)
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
        localStorage.removeItem('pt_token')
        localStorage.removeItem('pt_user')
      }
      throw new ApiError(respData.code ?? axiosErr.response?.status ?? 500, respData.message, respData.traceId)
    }
    throw new ApiError(500, axiosErr.message || '网络连接异常，请检查后端服务是否启动')
  }
}

export default http
