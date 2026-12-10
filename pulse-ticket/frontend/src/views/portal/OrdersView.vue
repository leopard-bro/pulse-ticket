<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, Ticket } from 'lucide-vue-next'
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
  { label: '全部票夹', value: undefined },
  { label: '已生效（可入馆）', value: 1 },
  { label: '待结算', value: 0 },
  { label: '已退票', value: 3 },
  { label: '超时关闭', value: 2 }
]

/**
 * Keep the list compact by default; only auto-expand a ticket stub when explicitly
 * linked via `?highlight=<orderNo>` (or legacy `?expand=first`).
 */
function applyExplicitExpand() {
  const map = ticketByOrderNo.value
  const highlight = typeof route.query.highlight === 'string' ? route.query.highlight : ''
  if (highlight && map[highlight]) {
    expandedOrderNos.value[highlight] = true
  } else if (route.query.expand === 'first') {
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

async function fetchOrders(options: { refreshTickets?: boolean; applyExpand?: boolean } = {}) {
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

    if (options.applyExpand) {
      applyExplicitExpand()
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
  fetchOrders()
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
      ? `确定要取消「${order.spotName || `场馆 #${order.spotId}`}」的待结算订单吗？`
      : `确定要退订「${order.spotName || `场馆 #${order.spotId}`}」的 3D 虚拟参观数字通票吗？`,
    detail: isUnpaid
      ? `订单号：${order.orderNo}。取消后将立即释放票额与当前账号的申领名额。`
      : isFree
        ? `订单号：${order.orderNo}（免费通票）。退票后数字票根立即作废，并释放名额以供重新申领。`
        : `订单号：${order.orderNo} · 退款金额 ¥${Number(order.payAmount).toFixed(2)}。退票后数字票根立即作废，票款原路退回，账号申领名额同步释放。`,
    confirmText: isUnpaid ? '确认取消' : '确认退票',
    tone: isUnpaid ? 'warning' : 'danger'
  })
  if (!accepted) return

  processingOrder.value = order.orderNo
  try {
    await orderApi.cancel(order.orderNo)
    toast.success(
      isUnpaid
        ? '订单已取消，票额已释放'
        : isFree
          ? '退票成功，数字票根已作废并释放名额'
          : '退票成功，票款已原路退回并释放名额'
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

onMounted(() => fetchOrders({ refreshTickets: true, applyExpand: true }))
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
    <!-- Curatorial Page Header -->
    <div class="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-ivory-300/90">
      <div>
        <div class="editorial-kicker">My Digital Passes</div>
        <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900 flex items-center gap-2.5 mt-1">
          <Ticket class="w-6 h-6 text-cinnabar-600" />
          我的门票夹
        </h1>
        <p class="text-xs sm:text-sm text-ink-500 mt-1">
          收藏本人账号的 3D 虚拟参观数字纪念票根，点击场馆名称可直达详情与观展笔记
        </p>
      </div>
      <span class="text-xs font-mono text-ink-400 tabular-nums">
        {{ String(total).padStart(2, '0') }} RECORDS
      </span>
    </div>

    <!-- Status Filter Bar -->
    <div class="flex gap-2 flex-wrap">
      <button
        v-for="tab in tabs"
        :key="tab.label"
        type="button"
        @click="selectTab(tab.value)"
        class="px-3.5 py-1.5 rounded-lg text-xs font-medium border transition"
        :class="
          activeStatus === tab.value
            ? 'bg-ink-900 text-ivory-50 border-ink-900'
            : 'bg-ivory-50 text-ink-600 border-ivory-300 hover:border-ink-500 hover:text-ink-900'
        "
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="loading" class="space-y-4">
      <div v-for="n in 3" :key="n" class="xuan-card rounded-2xl h-36 animate-pulse"></div>
    </div>

    <div
      v-else-if="orders.length === 0"
      class="xuan-card rounded-2xl p-14 text-center space-y-3"
    >
      <div class="w-11 h-11 rounded-lg seal-outline mx-auto text-base">票</div>
      <div class="font-serif text-lg font-bold text-ink-900">当前分类暂无门票记录</div>
      <p class="text-xs text-ink-500">前往展馆大厅探索故宫博物院、三星堆博物馆等 3D 沉浸特展。</p>
      <RouterLink
        to="/"
        class="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-ivory-50 text-xs font-semibold transition"
      >
        前往展馆大厅
        <ArrowRight class="w-3.5 h-3.5" />
      </RouterLink>
    </div>

    <div v-else class="space-y-4 animate-fade-up">
      <OrderCard
        v-for="order in orders"
        :key="order.orderNo"
        :order="order"
        :ticket="ticketByOrderNo[order.orderNo]"
        :highlighted="route.query.highlight === order.orderNo"
        :expanded="Boolean(expandedOrderNos[order.orderNo])"
        :processing="processingOrder === order.orderNo"
        @pay="(no) => router.push({ path: `/cashier/${no}`, query: { from: '/orders' } })"
        @enter-tour="
          (spotId) =>
            router.push({ path: `/spots/${spotId}/virtual-tour`, query: { from: '/orders' } })
        "
        @toggle-ticket="toggleTicketPanel"
        @cancel-or-refund="handleCancelOrRefund"
        @copy-code="copyCode"
      />

      <!-- Cursor Pagination -->
      <div v-if="pageIndex > 0 || hasMore" class="flex items-center justify-center gap-3 pt-4">
        <button
          type="button"
          :disabled="pageIndex <= 0"
          @click="goPrevPage"
          class="px-4 py-1.5 rounded-lg border border-ivory-300 bg-ivory-50 text-xs text-ink-700 hover:border-ink-500 disabled:opacity-40 transition"
        >
          上一页
        </button>
        <span class="px-2 py-1.5 text-xs text-ink-500 tabular-nums font-mono">第 {{ pageIndex + 1 }} 页</span>
        <button
          type="button"
          :disabled="!hasMore"
          @click="goNextPage"
          class="px-4 py-1.5 rounded-lg border border-ivory-300 bg-ivory-50 text-xs text-ink-700 hover:border-ink-500 disabled:opacity-40 transition"
        >
          下一页
        </button>
      </div>
    </div>
  </div>
</template>
