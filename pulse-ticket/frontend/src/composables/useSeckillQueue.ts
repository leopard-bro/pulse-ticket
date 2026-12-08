import { onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage, orderApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const POLL_INTERVAL_MS = 800
const MAX_POLL_ATTEMPTS = 20
const REDIRECT_DELAY_MS = 700

/**
 * Encapsulates account-bound 3D digital pass seckill submission, async MQ order polling,
 * and safe timer teardown.
 */
export function useSeckillQueue() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const toast = useToastStore()

  const booking = ref(false)
  const queueModalOpen = ref(false)
  const queueOrderNo = ref('')
  const queueStatus = ref('QUEUING')
  const queueMessage = ref('正在为您锁定限量数字门票...')

  let pollTimer: number | null = null
  let redirectTimer: number | null = null

  function stopPolling() {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer)
      pollTimer = null
    }
    if (redirectTimer !== null) {
      window.clearTimeout(redirectTimer)
      redirectTimer = null
    }
  }

  function startPolling(orderNo: string) {
    stopPolling()
    let attempts = 0
    pollTimer = window.setInterval(async () => {
      attempts++
      try {
        const res = await orderApi.pollResult(orderNo)
        queueStatus.value = res.status
        queueMessage.value = res.message
        if (res.status === 'PAID') {
          stopPolling()
          toast.success('领取成功！3D 虚拟参观门票已自动发放至您的账号')
          redirectTimer = window.setTimeout(() => {
            queueModalOpen.value = false
            router.push({ path: '/orders', query: { highlight: orderNo } })
          }, REDIRECT_DELAY_MS)
        } else if (res.status === 'UNPAID') {
          stopPolling()
          toast.success('锁定门票成功！正在前往收银台')
          redirectTimer = window.setTimeout(() => {
            queueModalOpen.value = false
            router.push(`/cashier/${orderNo}`)
          }, REDIRECT_DELAY_MS)
        } else if (res.status === 'FAILED' || res.status === 'CLOSED_TIMEOUT') {
          stopPolling()
          toast.error(res.message || '抢购未成功')
        }
      } catch {
        // Transient polling errors are tolerated within attempt budget
      }
      if (attempts >= MAX_POLL_ATTEMPTS) {
        stopPolling()
        queueMessage.value = '订单仍在异步建单队列中，您可前往「我的门票」查看最新进度'
      }
    }, POLL_INTERVAL_MS)
  }

  async function submitSeckill(spotId: number) {
    if (!auth.isAuthenticated) {
      toast.info('请先登录后使用本人账号购票')
      router.push({ name: 'login', query: { redirect: route.fullPath } })
      return
    }

    booking.value = true
    try {
      const res = await orderApi.seckill({ spotId })
      queueOrderNo.value = res.orderNo
      queueStatus.value = res.status
      queueMessage.value = res.message
      queueModalOpen.value = true
      startPolling(res.orderNo)
    } catch (e: unknown) {
      toast.error(getErrorMessage(e, '抢购失败'))
    } finally {
      booking.value = false
    }
  }

  function closeAndGoOrders() {
    stopPolling()
    queueModalOpen.value = false
    router.push('/orders')
  }

  function resetQueue() {
    stopPolling()
    queueModalOpen.value = false
    queueOrderNo.value = ''
    queueStatus.value = 'QUEUING'
    queueMessage.value = '正在为您锁定限量数字门票...'
  }

  onUnmounted(stopPolling)

  return {
    booking,
    queueModalOpen,
    queueOrderNo,
    queueStatus,
    queueMessage,
    submitSeckill,
    closeAndGoOrders,
    resetQueue,
    stopPolling
  }
}
