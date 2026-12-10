import { onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage, orderApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const POLL_INTERVAL_MS = 800
const MAX_POLL_ATTEMPTS = 20
const REDIRECT_DELAY_MS = 700

export interface UseSeckillQueueOptions {
  /** Invoked when a free pass is issued directly (PAID) so the detail view can refresh ticket status in place. */
  onTicketIssued?: () => void | Promise<void>
}

/**
 * Encapsulates account-bound 3D digital pass seckill submission, async MQ order polling,
 * user-controlled next steps on free issuance / failure, and safe timer teardown.
 */
export function useSeckillQueue(options: UseSeckillQueueOptions = {}) {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const toast = useToastStore()

  const booking = ref(false)
  const queueModalOpen = ref(false)
  const queueOrderNo = ref('')
  const queueStatus = ref('QUEUING')
  const queueMessage = ref('正在为您锁定限量数字通票...')
  const pollExhausted = ref(false)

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
    pollExhausted.value = false
    let attempts = 0
    pollTimer = window.setInterval(async () => {
      attempts++
      try {
        const res = await orderApi.pollResult(orderNo)
        queueStatus.value = res.status
        queueMessage.value = res.message
        if (res.status === 'PAID') {
          stopPolling()
          toast.success('数字通票已签发至您的账号')
          await options.onTicketIssued?.()
        } else if (res.status === 'UNPAID') {
          stopPolling()
          toast.success('票额已锁定，即将前往结算台')
          const fromPath = route.fullPath
          redirectTimer = window.setTimeout(() => {
            queueModalOpen.value = false
            router.push({
              path: `/cashier/${orderNo}`,
              query: { from: fromPath }
            })
          }, REDIRECT_DELAY_MS)
        } else if (res.status === 'FAILED' || res.status === 'CLOSED_TIMEOUT') {
          stopPolling()
          toast.error(res.message || '本次抢购未成功')
        }
      } catch {
        // Transient polling errors are tolerated within attempt budget
      }
      if (attempts >= MAX_POLL_ATTEMPTS) {
        stopPolling()
        pollExhausted.value = true
        queueMessage.value = '订单仍在异步建单队列中，您可以关闭弹窗稍后刷新，或前往「我的门票」查看最新进度。'
      }
    }, POLL_INTERVAL_MS)
  }

  async function submitSeckill(spotId: number) {
    if (!auth.isAuthenticated) {
      toast.info('请先登录后使用本人账号申领通票')
      router.push({ name: 'login', query: { redirect: route.fullPath } })
      return
    }

    booking.value = true
    try {
      const res = await orderApi.seckill({ spotId })
      queueOrderNo.value = res.orderNo
      queueStatus.value = res.status
      queueMessage.value = res.message
      pollExhausted.value = false
      queueModalOpen.value = true
      startPolling(res.orderNo)
    } catch (e: unknown) {
      toast.error(getErrorMessage(e, '申领通票失败'))
    } finally {
      booking.value = false
    }
  }

  function closeModal() {
    stopPolling()
    queueModalOpen.value = false
  }

  function closeAndGoOrders(highlight = false) {
    stopPolling()
    queueModalOpen.value = false
    if (highlight && queueOrderNo.value) {
      router.push({ path: '/orders', query: { highlight: queueOrderNo.value } })
    } else {
      router.push('/orders')
    }
  }

  function goCashierNow() {
    if (!queueOrderNo.value) return
    stopPolling()
    queueModalOpen.value = false
    router.push({
      path: `/cashier/${queueOrderNo.value}`,
      query: { from: route.fullPath }
    })
  }

  function resetQueue() {
    stopPolling()
    queueModalOpen.value = false
    queueOrderNo.value = ''
    queueStatus.value = 'QUEUING'
    queueMessage.value = '正在为您锁定限量数字通票...'
    pollExhausted.value = false
  }

  onUnmounted(stopPolling)

  return {
    booking,
    queueModalOpen,
    queueOrderNo,
    queueStatus,
    queueMessage,
    pollExhausted,
    submitSeckill,
    closeModal,
    closeAndGoOrders,
    goCashierNow,
    resetQueue,
    stopPolling
  }
}
