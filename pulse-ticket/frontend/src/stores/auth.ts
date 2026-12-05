import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authApi } from '@/api/endpoints'
import type { AuthTokenVO, UserProfile } from '@/types/api'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string>(localStorage.getItem('pt_token') || '')
  const user = ref<UserProfile | null>(loadSavedUser())

  const isAuthenticated = computed(() => Boolean(token.value && user.value))
  const isAdmin = computed(() => user.value?.role === 'ADMIN')
  const isGateOrAdmin = computed(
    () => user.value?.role === 'ADMIN' || user.value?.role === 'GATE_STAFF'
  )

  function setSession(payload: AuthTokenVO) {
    token.value = payload.token
    user.value = payload.user
    localStorage.setItem('pt_token', payload.token)
    localStorage.setItem('pt_user', JSON.stringify(payload.user))
  }

  async function refreshProfile() {
    if (!token.value) return
    try {
      const profile = await authApi.me()
      user.value = profile
      localStorage.setItem('pt_user', JSON.stringify(profile))
    } catch {
      logout()
    }
  }

  function logout() {
    token.value = ''
    user.value = null
    localStorage.removeItem('pt_token')
    localStorage.removeItem('pt_user')
  }

  return {
    token,
    user,
    isAuthenticated,
    isAdmin,
    isGateOrAdmin,
    setSession,
    refreshProfile,
    logout
  }
})

function loadSavedUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem('pt_user')
    return raw ? (JSON.parse(raw) as UserProfile) : null
  } catch {
    return null
  }
}
