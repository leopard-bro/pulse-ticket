<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { orderApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { OrderVO } from '@/types/api'
import { ClipboardList, Compass, CreditCard, RotateCcw, Ticket } from 'lucide-vue-next'

const router = useRouter()
const toast = useToastStore()

const activeStatus = ref<number | undefined>(undefined)
const size = 10
const total = ref(0)
const cursorStack = ref<(string | undefined)[]>([undefined])
const pageIndex = ref(0)
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)
const orders = ref<OrderVO[]>([])
const loading = ref(true)
const processingOrder = ref('')

const tabs: { label: string; value: number | undefined }[] = [
  { label: '全部订单', value: undefined },
  { label: '待支付', value: 0 },
  { label: '已出票', value: 1 },
  { label: '已核销', value: 4 },
  { label: '已退票', value: 3 },
  { label: '超时关闭', value: 2 }
]

async function fetchOrders() {
  loading.value = true
  try {
    const res = await orderApi.myOrders({
      status: activeStatus.value,
      cursor: cursorStack.value[pageIndex.value],
      size
    })
    orders.value = res.records
    total.value = res.total
    nextCursor.value = res.nextCursor ?? null
    hasMore.value = Boolean(res.hasMore)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载订单列表失败')
  } finally {
    loading.value = false
  }
}

function resetAndFetch() {
  cursorStack.value = [undefined]
  pageIndex.value = 0
  nextCursor.value = null
  hasMore.value = false
  fetchOrders()
}

function selectTab(val: number | undefined) {
  activeStatus.value = val
  resetAndFetch()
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

async function handleCancelOrRefund(order: OrderVO) {
  const actionLabel = order.status === 0 ? '取消该待支付订单' : '申请退票并释放实名名额'
  if (!window.confirm(`确定要${actionLabel}吗？（订单号 ${order.orderNo}）`)) return

  processingOrder.value = order.orderNo
  try {
    await orderApi.cancel(order.orderNo)
    toast.success(order.status === 0 ? '订单已取消，库存已释放' : '退票成功！电子票已作废，双端库存已回补')
    cursorStack.value = [undefined]
    pageIndex.value = 0
    await fetchOrders()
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

onMounted(fetchOrders)
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900 flex items-center gap-2">
          <ClipboardList class="w-6 h-6 text-cinnabar-600" />
          我的票务订单
        </h1>
        <p class="text-xs text-slate-500 mt-1">支持待支付订单前往收银台、已出票订单规则内自助退票并即时回补库存</p>
      </div>
      <span class="text-xs text-slate-500 tabular-nums">共 {{ total }} 条记录</span>
    </div>

    <!-- Filter Tabs -->
    <div class="flex gap-2 flex-wrap mb-5">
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
      <div v-for="n in 3" :key="n" class="bg-white rounded-2xl h-32 border border-ivory-300 animate-pulse"></div>
    </div>

    <div v-else-if="orders.length === 0" class="bg-white rounded-2xl border border-ivory-300 p-12 text-center text-slate-500 text-sm">
      暂无对应状态的订单记录。
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="order in orders"
        :key="order.orderNo"
        class="bg-white rounded-2xl border border-ivory-300 p-5 shadow-sm hover:border-cinnabar-500/40 transition"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-ivory-200 text-xs">
          <div class="text-slate-500 tabular-nums">
            订单号：<span class="font-mono font-medium text-ink-800">{{ order.orderNo }}</span>
            <span class="mx-2 text-ivory-300">|</span>
            下单时间：{{ order.createdAt }}
          </div>
          <span class="px-2.5 py-0.5 rounded-full font-semibold" :class="statusBadgeClass(order.status)">
            {{ order.statusLabel }}
          </span>
        </div>

        <div class="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <h2 class="font-serif text-lg font-bold text-ink-900">{{ order.spotName || `景区 #${order.spotId}` }}</h2>
            <div class="text-xs text-slate-600 tabular-nums">
              游览场次：{{ order.playDate }} {{ order.timeSlotLabel }} · 出行人：<strong>{{ order.visitorName }}</strong>
            </div>
            <div v-if="order.status === 0 && order.expireAt" class="text-xs text-amber-700 tabular-nums">
              支付截止：{{ order.expireAt }}
            </div>
          </div>

          <div class="flex items-center gap-3">
            <div class="text-right mr-2">
              <div class="text-[11px] text-slate-400">订单金额</div>
              <div class="text-lg font-bold text-cinnabar-600 tabular-nums">¥{{ Number(order.payAmount).toFixed(2) }}</div>
            </div>

            <button
              v-if="order.status === 0"
              @click="router.push(`/cashier/${order.orderNo}`)"
              class="px-4 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CreditCard class="w-3.5 h-3.5" />
              去支付
            </button>

            <button
              v-if="(order.status === 1 || order.status === 4) && order.virtualTourEnabled"
              @click="router.push(`/spots/${order.spotId}/virtual-tour`)"
              class="px-4 py-2 rounded-xl bg-gradient-to-r from-ink-900 to-cinnabar-700 hover:from-ink-800 hover:to-cinnabar-600 text-amber-100 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Compass class="w-3.5 h-3.5 text-amber-300" />
              3D 漫游
            </button>

            <button
              v-if="order.status === 1 || order.status === 4"
              @click="router.push('/tickets')"
              class="px-4 py-2 rounded-xl bg-ink-800 hover:bg-ink-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Ticket class="w-3.5 h-3.5" />
              电子票
            </button>

            <button
              v-if="order.status === 0 || order.status === 1"
              :disabled="processingOrder === order.orderNo"
              @click="handleCancelOrRefund(order)"
              class="px-3.5 py-2 rounded-xl border border-ivory-300 hover:border-red-400 hover:text-red-700 text-slate-600 text-xs font-medium inline-flex items-center gap-1"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              {{ order.status === 0 ? '取消' : '退票' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Cursor Pagination (Seek without OFFSET) -->
      <div v-if="pageIndex > 0 || hasMore" class="flex items-center justify-center gap-2 pt-4">
        <button
          :disabled="pageIndex <= 0"
          @click="goPrevPage"
          class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white text-xs disabled:opacity-40"
        >
          上一页
        </button>
        <span class="px-3 py-1.5 text-xs text-slate-600 tabular-nums">第 {{ pageIndex + 1 }} 页 · 游标分页</span>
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
