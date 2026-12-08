<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { orderApi, ticketApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatDateTime } from '@/utils/datetime'
import type { ETicketVO, OrderVO } from '@/types/api'
import QrCodeCanvas from '@/components/QrCodeCanvas.vue'
import {
  Compass,
  Copy,
  CreditCard,
  QrCode,
  RotateCcw,
  Ticket,
  ChevronDown,
  ChevronUp
} from 'lucide-vue-next'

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

async function fetchOrdersAndTickets() {
  loading.value = true
  try {
    const [orderRes, ticketList] = await Promise.all([
      orderApi.myOrders({
        status: activeStatus.value,
        cursor: cursorStack.value[pageIndex.value],
        size
      }),
      ticketApi.myTickets()
    ])
    orders.value = orderRes.records
    total.value = orderRes.total
    nextCursor.value = orderRes.nextCursor ?? null
    hasMore.value = Boolean(orderRes.hasMore)

    const map: Record<string, ETicketVO> = {}
    ticketList.forEach((t) => {
      map[String(t.orderNo)] = t
    })
    ticketByOrderNo.value = map

    const highlight = typeof route.query.highlight === 'string' ? route.query.highlight : ''
    if (highlight && map[highlight]) {
      expandedOrderNos.value[highlight] = true
    } else if (route.query.expand === 'first' || activeStatus.value === 1) {
      const firstWithTicket = orderRes.records.find((o) => Boolean(map[o.orderNo]))
      if (firstWithTicket) {
        expandedOrderNos.value[firstWithTicket.orderNo] = true
      }
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载门票与订单失败')
  } finally {
    loading.value = false
  }
}

function resetAndFetch() {
  cursorStack.value = [undefined]
  pageIndex.value = 0
  nextCursor.value = null
  hasMore.value = false
  fetchOrdersAndTickets()
}

function selectTab(val: number | undefined) {
  activeStatus.value = val
  resetAndFetch()
}

function goPrevPage() {
  if (pageIndex.value <= 0) return
  pageIndex.value--
  fetchOrdersAndTickets()
}

function goNextPage() {
  if (!hasMore.value || !nextCursor.value) return
  cursorStack.value[pageIndex.value + 1] = nextCursor.value
  pageIndex.value++
  fetchOrdersAndTickets()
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
  const isFree = Number(order.payAmount) === 0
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
    await fetchOrdersAndTickets()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '操作失败')
  } finally {
    processingOrder.value = ''
  }
}

function statusBadgeClass(status: number): string {
  switch (status) {
    case 0:
      return 'bg-amber-100 text-amber-800'
    case 1:
      return 'bg-emerald-100 text-emerald-800'
    case 4:
      return 'bg-sky-100 text-sky-800'
    case 3:
      return 'bg-slate-200 text-slate-700'
    default:
      return 'bg-slate-100 text-slate-500'
  }
}

function passStatusLabel(order: OrderVO): string {
  if (order.status === 1) return '已生效'
  return order.statusLabel
}

function passTypeText(order: OrderVO): string {
  if (order.timeSlot === 0) return '3D 虚拟参观通票（不限时段）'
  if (order.playDate) return `${order.playDate} ${order.timeSlotLabel}`
  return order.timeSlotLabel || '3D 虚拟参观通票'
}

onMounted(fetchOrdersAndTickets)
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

    <div v-else-if="orders.length === 0" class="bg-white rounded-2xl border border-ivory-300 p-12 text-center text-slate-500 text-sm">
      暂无对应状态的门票记录，前往「景区大厅」解锁您的 3D 云游体验吧。
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="order in orders"
        :key="order.orderNo"
        class="bg-white rounded-2xl border shadow-sm transition overflow-hidden"
        :class="
          route.query.highlight === order.orderNo
            ? 'border-cinnabar-500 ring-2 ring-cinnabar-500/15'
            : 'border-ivory-300 hover:border-cinnabar-500/40'
        "
      >
        <div class="p-5">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-ivory-200 text-xs">
            <div class="text-slate-500 tabular-nums">
              订单号：<span class="font-mono font-medium text-ink-800">{{ order.orderNo }}</span>
              <span class="mx-2 text-ivory-300">|</span>
              下单时间：{{ formatDateTime(order.createdAt) }}
            </div>
            <span class="px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap" :class="statusBadgeClass(order.status)">
              {{ passStatusLabel(order) }}
            </span>
          </div>

          <div class="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div class="space-y-1">
              <h2 class="font-serif text-lg font-bold text-ink-900">{{ order.spotName || `景区 #${order.spotId}` }}</h2>
              <div class="text-xs text-slate-600">
                {{ passTypeText(order) }} · 持票账号：<strong class="text-ink-900">{{ order.visitorName }}</strong>
              </div>
              <div v-if="order.status === 0 && order.expireAt" class="text-xs text-amber-700 tabular-nums">
                支付截止：{{ formatDateTime(order.expireAt) }}
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div class="text-right mr-2">
                <div class="text-[11px] text-slate-400">订单金额</div>
                <div
                  class="text-lg font-bold tabular-nums"
                  :class="Number(order.payAmount) === 0 ? 'text-emerald-700' : 'text-cinnabar-600'"
                >
                  {{ Number(order.payAmount) === 0 ? '免费' : `¥${Number(order.payAmount).toFixed(2)}` }}
                </div>
              </div>

              <button
                v-if="order.status === 0"
                @click="router.push(`/cashier/${order.orderNo}`)"
                class="px-4 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CreditCard class="w-3.5 h-3.5" />
                去支付
              </button>

              <button
                v-if="(order.status === 1 || order.status === 4) && order.virtualTourEnabled"
                @click="router.push(`/spots/${order.spotId}/virtual-tour`)"
                class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-ink-900 to-cinnabar-700 hover:from-ink-800 hover:to-cinnabar-600 text-amber-100 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <Compass class="w-3.5 h-3.5 text-amber-300" />
                进入 3D 实景
              </button>

              <button
                v-if="ticketByOrderNo[order.orderNo]"
                type="button"
                @click="toggleTicketPanel(order.orderNo)"
                class="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                :class="
                  expandedOrderNos[order.orderNo]
                    ? 'bg-ivory-200 text-ink-900 border border-ivory-300'
                    : 'bg-ink-800 hover:bg-ink-900 text-white'
                "
              >
                <QrCode class="w-3.5 h-3.5" />
                <span>{{ expandedOrderNos[order.orderNo] ? '收起凭证' : '数字凭证' }}</span>
                <ChevronUp v-if="expandedOrderNos[order.orderNo]" class="w-3.5 h-3.5" />
                <ChevronDown v-else class="w-3.5 h-3.5" />
              </button>

              <button
                v-if="order.status === 0 || order.status === 1"
                :disabled="processingOrder === order.orderNo"
                @click="handleCancelOrRefund(order)"
                class="px-3.5 py-2 rounded-xl border border-ivory-300 hover:border-red-400 hover:text-red-700 text-slate-600 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw class="w-3.5 h-3.5" />
                {{ order.status === 0 ? '取消' : '退票' }}
              </button>
            </div>
          </div>
        </div>

        <!-- Embedded Commemorative Digital Pass Drawer -->
        <div
          v-if="ticketByOrderNo[order.orderNo] && expandedOrderNos[order.orderNo]"
          class="border-t border-dashed border-ivory-300 bg-ivory-50/90 px-5 py-4 flex flex-col sm:flex-row items-center gap-5"
        >
          <QrCodeCanvas
            :value="ticketByOrderNo[order.orderNo].ticketCode"
            :size="116"
            :dimmed="ticketByOrderNo[order.orderNo].ticketStatus === 2"
          />

          <div class="flex-1 min-w-0 space-y-2 text-xs w-full">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-semibold text-ink-900 text-sm">3D 虚拟参观数字纪念票根</span>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap"
                :class="
                  ticketByOrderNo[order.orderNo].ticketStatus === 2
                    ? 'bg-slate-200 text-slate-600 border-slate-300'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                "
              >
                {{ ticketByOrderNo[order.orderNo].ticketStatus === 2 ? '已作废' : '永久有效' }}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600">
              <div>
                持票账号：<strong class="text-ink-900">{{ ticketByOrderNo[order.orderNo].visitorName }}</strong>
                <span
                  v-if="ticketByOrderNo[order.orderNo].idCardMasked && ticketByOrderNo[order.orderNo].idCardMasked.startsWith('@')"
                  class="ml-1.5 text-slate-400"
                >
                  {{ ticketByOrderNo[order.orderNo].idCardMasked }}
                </span>
              </div>
              <div class="flex items-center gap-1.5">
                <span>数字票号：</span>
                <code class="font-mono font-bold text-sm text-cinnabar-700 bg-cinnabar-50 px-2 py-0.5 rounded">
                  {{ ticketByOrderNo[order.orderNo].ticketCode }}
                </code>
                <button
                  type="button"
                  @click="copyCode(ticketByOrderNo[order.orderNo].ticketCode)"
                  class="p-1 rounded hover:bg-ivory-200 text-slate-500"
                  title="复制数字票号"
                  aria-label="复制数字票号"
                >
                  <Copy class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div class="text-[11px] text-slate-500">
              {{
                ticketByOrderNo[order.orderNo].ticketStatus === 2
                  ? '该门票已随退票作废。'
                  : '凭本人登录账号即可无限次进入该景区 3D 虚拟展馆漫游，不限日期与时段。'
              }}
            </div>
          </div>
        </div>
      </div>

      <!-- Cursor Pagination -->
      <div v-if="pageIndex > 0 || hasMore" class="flex items-center justify-center gap-2 pt-4">
        <button
          :disabled="pageIndex <= 0"
          @click="goPrevPage"
          class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white text-xs disabled:opacity-40"
        >
          上一页
        </button>
        <span class="px-3 py-1.5 text-xs text-slate-600 tabular-nums">第 {{ pageIndex + 1 }} 页</span>
        <button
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
