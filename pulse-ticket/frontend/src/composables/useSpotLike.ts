import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage, spotInteractionApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { SpotDetailVO } from '@/types/spot'

/**
 * Shared optimistic spot-like composable with auth guard, per-spot in-flight deduping,
 * and automatic rollback on network/API failure.
 */
export function useSpotLike() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const toast = useToastStore()
  const pendingIds = ref(new Set<number>())

  async function toggleSpotLike(
    spot: Pick<SpotDetailVO, 'id' | 'likedByMe' | 'likeCount'>,
    loginHint = '请先登录后为心仪景点点赞'
  ) {
    if (!auth.isAuthenticated) {
      toast.info(loginHint)
      router.push({ name: 'login', query: { redirect: route.fullPath } })
      return
    }
    if (pendingIds.value.has(spot.id)) return

    pendingIds.value.add(spot.id)
    const prevLiked = spot.likedByMe
    const prevCount = spot.likeCount
    spot.likedByMe = !prevLiked
    spot.likeCount = Math.max(0, prevCount + (spot.likedByMe ? 1 : -1))

    try {
      const res = await spotInteractionApi.toggleSpotLike(spot.id)
      spot.likedByMe = res.liked
      spot.likeCount = res.likeCount
    } catch (e: unknown) {
      spot.likedByMe = prevLiked
      spot.likeCount = prevCount
      toast.error(getErrorMessage(e, '点赞失败'))
    } finally {
      pendingIds.value.delete(spot.id)
    }
  }

  return {
    toggleSpotLike
  }
}
