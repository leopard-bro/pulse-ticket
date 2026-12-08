import http, { unwrap } from './http'
import type { AuthTokenVO, UserProfile } from '@/types/auth'

export const authApi = {
  login: (payload: { username: string; password: string }) =>
    unwrap<AuthTokenVO>(http.post('/auth/login', payload)),
  register: (payload: {
    username: string
    password: string
    nickname?: string
    phone?: string
  }) => unwrap<AuthTokenVO>(http.post('/auth/register', payload)),
  me: () => unwrap<UserProfile>(http.get('/auth/me'))
}
