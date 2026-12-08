<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Ticket } from 'lucide-vue-next'
import { getErrorMessage, orderApi, ticketApi } from '@/api'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { isFreeAmount } from '@/utils/formatters'
import type { ETicketVO, OrderVO } from '@/types/order'
import OrderCard from '@/components/orders/OrderCard.vue'

const route = useRoute()
const router = useRouter()
const toast = useToastStore()
const confirm = useConfirmStore()

const initialStatus = (() => {
  const raw = route.query.status
  if (typeof raw === 'string' && raw !== '' && !Number.isNaN(Number(raw))) {
    return Number(raw)
  }
  return undefined
})()

const activeStatus = ref<number | undefined>(initialStatus)
const size = 10
const total = ref(0)
const cursorStack = ref<(string | undefined)[]>([undefined])
const pageIndex = ref(0)
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)
const orders = ref<OrderVO[]>([])
const ticketByOrderNo = ref<Record<string, ETicketVO>>({})
const expandedOrderNos = ref<Record<string, boolean>>({})
const loading = ref(true)
const processingOrder = ref('')

const tabs: { label: string; value: number | undefined }[] = [
  { label: '全部门票', value: undefined },
  { label: '已生效（可游览）', value: 1 },
  { label: '待支付', value: 0 },
  { label: '已退票', value: 3 },
  { label: '超时关闭', value: 2 }
]

function applyAutoExpand() {
  const map = ticketByOrderNo.value
  const highlight = typeof route.query.highlight === 'string' ? route.query.highlight : ''
  if (highlight && map[highlight]) {
    expandedOrderNos.value[highlight] = true
  } else if (route.query.expand === 'first' || activeStatus.value === 1) {
    const firstWithTicket = orders.value.find((o) => Boolean(map[o.orderNo]))
    if (firstWithTicket) {
      expandedOrderNos.value[firstWithTicket.orderNo] = true
    }
  }
}

async function fetchTickets() {
  const ticketList = await ticketApi.myTickets()
  const map: Record<string, ETicketVO> = {}
  ticketList.forEach((t) => {
    map[String(t.orderNo)] = t
  })
  ticketByOrderNo.value = map
}

async function fetchOrders(options: { refreshTickets?: boolean; autoExpand?: boolean } = {}) {
  loading.value = true
  try {
    const orderPromise = orderApi.myOrders({
      status: activeStatus.value,
      cursor: cursorStack.value[pageIndex.value],
      size
    })
    const [orderRes] = await Promise.all([
      orderPromise,
      options.refreshTickets ? fetchTickets() : Promise.resolve()
    ])
    orders.value = orderRes.records
    total.value = orderRes.total
    nextCursor.value = orderRes.nextCursor ?? null
    hasMore.value = Boolean(orderRes.hasMore)

    if (options.autoExpand) {
      applyAutoExpand()
    }
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '加载门票与订单失败'))
  } finally {
    loading.value = false
  }
}

function selectTab(val: number | undefined) {
  activeStatus.value = val
  cursorStack.value = [undefined]
  pageIndex.value = 0
  nextCursor.value = null
  hasMore.value = false
  fetchOrders({ autoExpand: val === 1 })
}

function goPrevPage() {
  if (pageIndex.value <= 0) return
  pageIndex.value--
  fetchOrders()
}

function goNextPage() {
  if (!hasMore.value || !nextCursor.value) return
  cursorStack.value[pageIndex.value + 1] = nextCursor.value
  pageIndex.value++
  fetchOrders()
}

function toggleTicketPanel(orderNo: string) {
  expandedOrderNos.value[orderNo] = !expandedOrderNos.value[orderNo]
}

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toast.success(`已复制数字票号：${code}`)
  } catch {
    toast.info(`数字票号：${code}`)
  }
}

async function handleCancelOrRefund(order: OrderVO) {
  const isUnpaid = order.status === 0
  const isFree = isFreeAmount(order.payAmount)
  const accepted = await confirm.open({
    title: isUnpaid ? '取消待支付订单' : '确认申请退票',
    message: isUnpaid
      ? `确定要取消「${order.spotName || `景区 #${order.spotId}`}」的待支付订单吗？`
      : `确定要退订「${order.spotName || `景区 #${order.spotId}`}」的 3D 虚拟参观门票吗？`,
    detail: isUnpaid
      ? `订单号：${order.orderNo}。取消后将立即释放库存与当前账号的购票名额。`
      : isFree
        ? `订单号：${order.orderNo}（免费通票）。退票后数字凭证立即作废，并释放名额以供重新领取。`
        : `订单号：${order.orderNo} · 退款金额 ¥${Number(order.payAmount).toFixed(2)}。退票后数字凭证立即作废，票款原路退回，账号购票名额同步释放。`,
    confirmText: isUnpaid ? '确认取消' : '确认退票',
    tone: isUnpaid ? 'warning' : 'danger'
  })
  if (!accepted) return

  processingOrder.value = order.orderNo
  try {
    await orderApi.cancel(order.orderNo)
    toast.success(
      isUnpaid
        ? '订单已取消，库存已释放'
        : isFree
          ? '退票成功！数字凭证已作废并释放名额'
          : '退票成功！数字凭证已作废，票款已原路退回'
    )
    cursorStack.value = [undefined]
    pageIndex.value = 0
    await fetchOrders({ refreshTickets: true })
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '操作失败'))
  } finally {
    processingOrder.value = ''
  }
}

onMounted(() => fetchOrders({ refreshTickets: true, autoExpand: true }))
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900 flex items-center gap-2">
          <Ticket class="w-6 h-6 text-cinnabar-600" />
          我的门票
        </h1>
        <p class="text-xs text-slate-500 mt-1">
          管理本人账号的 3D 虚拟参观数字门票，随时一键进入 3D 实景漫游或办理自助退票
        </p>
      </div>
      <span class="text-xs text-slate-500 tabular-nums">共 {{ total }} 条记录</span>
    </div>

    <!-- Status Filter Tabs -->
    <div class="flex gap-2 flex-wrap">
      <button
        v-for="tab in tabs"
        :key="tab.label"
        type="button"
        @click="selectTab(tab.value)"
        class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
        :class="
          activeStatus === tab.value
            ? 'bg-ink-900 text-white border-ink-900'
            : 'bg-white text-slate-700 border-ivory-300 hover:border-cinnabar-500'
        "
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="loading" class="space-y-4">
      <div v-for="n in 3" :key="n" class="bg-white rounded-2xl h-36 border border-ivory-300 animate-pulse"></div>
    </div>

    <div
      v-else-if="orders.length === 0"
      class="bg-white rounded-2xl border border-ivory-300 p-12 text-center text-slate-500 text-sm"
    >
      暂无对应状态的门票记录，前往「景区大厅」解锁您的 3D 云游体验吧。
    </div>

    <div v-else class="space-y-4">
      <OrderCard
        v-for="order in orders"
        :key="order.orderNo"
        :order="order"
        :ticket="ticketByOrderNo[order.orderNo]"
        :highlighted="route.query.highlight === order.orderNo"
        :expanded="Boolean(expandedOrderNos[order.orderNo])"
        :processing="processingOrder === order.orderNo"
        @pay="(no) => router.push(`/cashier/${no}`)"
        @enter-tour="(spotId) => router.push(`/spots/${spotId}/virtual-tour`)"
        @toggle-ticket="toggleTicketPanel"
        @cancel-or-refund="handleCancelOrRefund"
        @copy-code="copyCode"
      />

      <!-- Cursor Pagination -->
      <div v-if="pageIndex > 0 || hasMore" class="flex items-center justify-center gap-2 pt-4">
        <button
          type="button"
          :disabled="pageIndex <= 0"
          @click="goPrevPage"
          class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white text-xs disabled:opacity-40"
        >
          上一页
        </button>
        <span class="px-3 py-1.5 text-xs text-slate-600 tabular-nums">第 {{ pageIndex + 1 }} 页</span>
        <button
          type="button"
          :disabled="!hasMore"
          @click="goNextPage"
          class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white text-xs disabled:opacity-40"
        >
          下一页
        </button>
      </div>
    </div>
  </div>
</template>
