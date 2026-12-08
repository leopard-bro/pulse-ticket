export type UserRole = 'USER' | 'ADMIN'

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
