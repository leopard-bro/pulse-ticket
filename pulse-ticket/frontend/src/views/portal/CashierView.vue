<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Compass, CreditCard, ShieldCheck } from 'lucide-vue-next'
import { getErrorMessage, orderApi, paymentApi, ticketApi } from '@/api'
import { useToastStore } from '@/stores/toast'
import { formatCountdown, parseServerDateTime } from '@/utils/datetime'
import { formatPassType, formatPrice } from '@/utils/formatters'
import { resolveBackLabel, resolveSafeBackPath } from '@/utils/navigation'
import type { ETicketVO, OrderVO } from '@/types/order'
import QrCodeCanvas from '@/components/common/QrCodeCanvas.vue'

const route = useRoute()
const router = useRouter()
const toast = useToastStore()

const orderNo = computed(() => String(route.params.orderNo))
const backPath = computed(() => resolveSafeBackPath(route.query.from, '/orders'))
const backLabel = computed(() => resolveBackLabel(backPath.value, '返回我的门票'))

const order = ref<OrderVO | null>(null)
const loading = ref(true)
const channel = ref<'MOCK_ALIPAY' | 'MOCK_WECHAT'>('MOCK_ALIPAY')
const paying = ref(false)
const issuedTicket = ref<ETicketVO | null>(null)

const remainingSeconds = ref(0)
const hasExpiry = ref(false)
let timer: number | null = null

const isExpired = computed(() => hasExpiry.value && order.value?.status === 0 && remainingSeconds.value <= 0)
const countdownText = computed(() => formatCountdown(remainingSeconds.value, false))

function stopCountdown() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function startCountdown() {
  stopCountdown()
  if (remainingSeconds.value <= 0) return
  timer = window.setInterval(() => {
    if (remainingSeconds.value > 1) {
      remainingSeconds.value--
    } else {
      remainingSeconds.value = 0
      stopCountdown()
    }
  }, 1000)
}

async function restoreIssuedTicketIfPaid(currentOrder: OrderVO) {
  if (currentOrder.status !== 1 && currentOrder.status !== 4) return
  try {
    const tickets = await ticketApi.myTickets()
    const matched = tickets.find((t) => String(t.orderNo) === String(currentOrder.orderNo))
    if (matched) {
      issuedTicket.value = matched
    }
  } catch {
    // Fallback gracefully to order summary card if ticket lookup fails
  }
}

async function loadOrder() {
  loading.value = true
  issuedTicket.value = null
  order.value = null
  stopCountdown()
  try {
    const fetched = await orderApi.detail(orderNo.value)
    order.value = fetched
    if (fetched.status === 1 || fetched.status === 4) {
      await restoreIssuedTicketIfPaid(fetched)
      return
    }
    const expireMs = parseServerDateTime(fetched.expireAt)
    if (expireMs !== null) {
      hasExpiry.value = true
      remainingSeconds.value = Math.max(0, Math.floor((expireMs - Date.now()) / 1000))
      if (fetched.status === 0 && remainingSeconds.value > 0) {
        startCountdown()
      }
    } else {
      hasExpiry.value = false
      remainingSeconds.value = 0
    }
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '加载订单失败'))
  } finally {
    loading.value = false
  }
}

async function handleMockPay() {
  if (!order.value || isExpired.value) return
  paying.value = true
  try {
    const cashier = await paymentApi.create({
      orderNo: order.value.orderNo,
      channel: channel.value
    })
    const ticket = await paymentApi.mockNotify({
      payNo: cashier.payNo,
      orderNo: cashier.orderNo,
      channel: cashier.channel,
      thirdPartyTradeNo: cashier.mockThirdPartyTradeNo,
      status: cashier.mockCallbackStatus,
      signature: cashier.mockCallbackSignature
    })
    stopCountdown()
    issuedTicket.value = ticket
    toast.success('核验通过，数字通票已签发')
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '支付结算失败'))
  } finally {
    paying.value = false
  }
}

watch(orderNo, loadOrder)
onMounted(loadOrder)
onUnmounted(stopCountdown)
</script>

<template>
  <div class="max-w-2xl mx-auto px-4 sm:px-6 py-9 sm:py-12">
    <RouterLink
      :to="backPath"
      class="inline-flex items-center gap-1.5 text-xs sm:text-sm text-ink-500 hover:text-cinnabar-600 transition mb-6"
    >
      <ArrowLeft class="w-4 h-4" />
      {{ backLabel }}
    </RouterLink>

    <div v-if="loading" class="xuan-card rounded-2xl h-80 animate-pulse"></div>

    <!-- Commemorative Issued Digital Pass Stub (also survives page refresh!) -->
    <div v-else-if="issuedTicket" class="xuan-card rounded-2xl overflow-hidden animate-fade-up">
      <div class="h-1.5 w-full bg-gradient-to-r from-cinnabar-700 via-gilt-500 to-bronze-700"></div>

      <div class="p-7 sm:p-9 text-center">
        <div class="w-12 h-12 rounded-xl bg-bronze-50 border border-bronze-200 text-bronze-600 mx-auto flex items-center justify-center mb-4">
          <CheckCircle2 class="w-6 h-6" />
        </div>
        <div class="editorial-kicker">Digital Pass Issued</div>
        <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900 mt-1">数字通票已签发</h1>
        <p class="text-xs sm:text-sm text-ink-500 mt-2">
          支付验签通过，本通票已绑定至您的当前账号，不限日期与时段随时入馆
        </p>

        <!-- Collectible Ticket Stub Frame -->
        <div class="mt-7 mx-auto max-w-md rounded-2xl bg-ivory-100/90 border border-ivory-300 overflow-hidden">
          <div class="px-5 py-4 flex items-center justify-between border-b border-dashed border-ivory-400">
            <div class="text-left">
              <div class="font-serif text-base font-bold text-ink-900">{{ issuedTicket.spotName }}</div>
              <div class="text-[11px] text-ink-500 mt-0.5">3D 虚拟参观数字通票 · 持票人：{{ issuedTicket.visitorName }}</div>
            </div>
            <span class="px-2 py-0.5 rounded seal-outline text-[10px]">永久有效</span>
          </div>

          <div class="py-6 px-5 flex flex-col items-center">
            <QrCodeCanvas :value="issuedTicket.ticketCode" :size="168" />
            <div class="mt-4 font-mono text-sm font-bold tracking-[0.14em] text-cinnabar-700 bg-cinnabar-50 border border-cinnabar-200/70 px-3.5 py-1 rounded-md">
              {{ issuedTicket.ticketCode }}
            </div>
          </div>
        </div>

        <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            v-if="issuedTicket.virtualTourEnabled"
            type="button"
            @click="
              router.push({
                path: `/spots/${issuedTicket.spotId}/virtual-tour`,
                query: { from: `/spots/${issuedTicket.spotId}` }
              })
            "
            class="px-6 py-3 rounded-xl bg-ink-900 hover:bg-ink-800 text-gilt-100 text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition border border-gilt-500/30"
          >
            <Compass class="w-4 h-4 text-gilt-300" />
            步入 3D 虚拟展馆
          </button>
          <button
            type="button"
            @click="router.push({ path: '/orders', query: { highlight: issuedTicket.orderNo } })"
            class="px-5 py-3 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-ivory-50 text-sm font-semibold inline-flex items-center gap-1.5 transition"
          >
            查看我的门票
            <ArrowRight class="w-4 h-4" />
          </button>
          <button
            type="button"
            @click="router.push('/')"
            class="px-5 py-3 rounded-xl border border-ivory-300 bg-ivory-50 hover:border-ink-400 text-ink-700 text-sm font-medium transition"
          >
            返回展馆大厅
          </button>
        </div>
      </div>
    </div>

    <!-- Concierge Checkout Desk -->
    <div v-else-if="order" class="xuan-card rounded-2xl overflow-hidden animate-fade-up">
      <!-- Dark Pine-Ink Header -->
      <div class="bg-ink-900 text-ivory-50 px-6 sm:px-7 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-gilt-500/30">
        <div>
          <div class="text-[10px] tracking-[0.22em] uppercase text-gilt-300">Bojing · PulseTicket Checkout</div>
          <h1 class="font-serif text-xl font-bold tracking-wide mt-0.5">博境数字通票结算台</h1>
          <p class="text-[11px] font-mono text-ink-400 mt-1 tabular-nums">单号 · {{ order.orderNo }}</p>
        </div>
        <div
          v-if="order.status === 0"
          class="flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-mono tabular-nums"
          :class="
            isExpired
              ? 'bg-cinnabar-800/40 border-cinnabar-500/50 text-cinnabar-100'
              : 'bg-gilt-500/15 border-gilt-300/35 text-gilt-200'
          "
        >
          <Clock class="w-4 h-4" />
          {{ isExpired ? '已逾时' : countdownText }}
        </div>
      </div>

      <div class="p-6 sm:p-7 space-y-6">
        <!-- Order Details Slip -->
        <div class="p-5 rounded-xl bg-ivory-100/90 border border-ivory-300/80 space-y-2.5 text-sm">
          <div class="flex justify-between gap-4">
            <span class="text-ink-500">预约场馆</span>
            <RouterLink :to="`/spots/${order.spotId}`" class="font-serif font-bold text-ink-900 hover:text-cinnabar-600 transition">
              {{ order.spotName }}
            </RouterLink>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-ink-500">通票权益</span>
            <span class="text-ink-800">{{ formatPassType(order) }}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-ink-500">绑定账号</span>
            <span class="text-ink-800 font-medium">{{ order.visitorName }}</span>
          </div>
          <div class="flex justify-between pt-3 mt-1 border-t border-dashed border-ivory-400 items-baseline">
            <span class="text-ink-600 font-medium">应付金额</span>
            <span class="font-serif text-2xl font-bold text-cinnabar-600 tabular-nums">
              {{ formatPrice(order.payAmount) }}
            </span>
          </div>
        </div>

        <div
          v-if="order.status !== 0"
          class="p-4 rounded-xl bg-gilt-50 border border-gilt-200 text-sm text-ink-800 space-y-3"
        >
          <div>当前订单状态为 <strong>{{ order.statusLabel }}</strong>，无需重复支付。</div>
          <div class="flex flex-wrap gap-2.5">
            <RouterLink
              :to="`/spots/${order.spotId}`"
              class="px-4 py-2 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-ivory-50 text-xs font-semibold transition"
            >
              返回场馆详情
            </RouterLink>
            <RouterLink
              to="/orders"
              class="px-4 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-ink-700 text-xs font-medium transition"
            >
              查看我的门票
            </RouterLink>
          </div>
        </div>

        <div
          v-else-if="isExpired"
          class="p-4 rounded-xl bg-cinnabar-50 border border-cinnabar-200 text-sm text-cinnabar-800 space-y-3"
        >
          <div>该订单已超过 15 分钟锁票时限，票额将自动回补至票池，请返回重新申领。</div>
          <button
            type="button"
            @click="router.push(`/spots/${order.spotId}`)"
            class="px-4 py-2 rounded-lg bg-cinnabar-600 hover:bg-cinnabar-700 text-ivory-50 text-xs font-semibold transition"
          >
            返回场馆重新预约
          </button>
        </div>

        <template v-else>
          <!-- Payment Channel Selector -->
          <div>
            <h2 class="text-xs font-semibold tracking-wider uppercase text-ink-500 mb-3 flex items-center gap-1.5">
              <CreditCard class="w-4 h-4 text-cinnabar-600" />
              选择结算通道（体验环境免真实扣款）
            </h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                @click="channel = 'MOCK_ALIPAY'"
                class="p-4 rounded-xl border text-left transition flex items-center justify-between gap-3"
                :class="
                  channel === 'MOCK_ALIPAY'
                    ? 'border-ink-900 bg-ivory-100 shadow-sm ring-1 ring-ink-900/10'
                    : 'border-ivory-300 bg-ivory-50 hover:border-ivory-400'
                "
              >
                <div>
                  <div class="font-semibold text-sm text-ink-900">支付宝模拟通道</div>
                  <div class="text-xs text-ink-500 mt-0.5">即时签名回调 · 自动出票</div>
                </div>
                <span
                  class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0"
                  :class="channel === 'MOCK_ALIPAY' ? 'border-cinnabar-600' : 'border-ivory-400'"
                >
                  <span v-if="channel === 'MOCK_ALIPAY'" class="w-2 h-2 rounded-full bg-cinnabar-600"></span>
                </span>
              </button>

              <button
                type="button"
                @click="channel = 'MOCK_WECHAT'"
                class="p-4 rounded-xl border text-left transition flex items-center justify-between gap-3"
                :class="
                  channel === 'MOCK_WECHAT'
                    ? 'border-ink-900 bg-ivory-100 shadow-sm ring-1 ring-ink-900/10'
                    : 'border-ivory-300 bg-ivory-50 hover:border-ivory-400'
                "
              >
                <div>
                  <div class="font-semibold text-sm text-ink-900">微信支付模拟通道</div>
                  <div class="text-xs text-ink-500 mt-0.5">即时签名回调 · 自动出票</div>
                </div>
                <span
                  class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0"
                  :class="channel === 'MOCK_WECHAT' ? 'border-cinnabar-600' : 'border-ivory-400'"
                >
                  <span v-if="channel === 'MOCK_WECHAT'" class="w-2 h-2 rounded-full bg-cinnabar-600"></span>
                </span>
              </button>
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-ivory-100/75 border border-ivory-300/70 text-xs text-ink-600 flex items-center gap-2.5">
            <ShieldCheck class="w-4 h-4 text-bronze-600 shrink-0" />
            <span>系统采用 HMAC-SHA256 回调验签与原子出票机制，核验通过后立即生成专属数字票根。</span>
          </div>

          <button
            type="button"
            @click="handleMockPay"
            :disabled="paying || isExpired"
            class="w-full py-3.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:opacity-60 text-ivory-50 font-semibold text-sm shadow-sm transition tracking-wide"
          >
            {{ paying ? '正在核验签名并签发通票...' : `确认结算 ${formatPrice(order.payAmount)}` }}
          </button>
        </template>
      </div>
    </div>

    <!-- Graceful Error / Retry State -->
    <div v-else class="xuan-card rounded-2xl p-12 text-center space-y-3">
      <div class="w-11 h-11 rounded-lg seal-outline mx-auto text-base">单</div>
      <div class="font-serif text-lg font-bold text-ink-900">暂未查询到该结算订单</div>
      <p class="text-xs text-ink-500">订单可能已失效或服务暂不可用，请重试或返回门票夹查看。</p>
      <div class="pt-2 flex items-center justify-center gap-2.5">
        <button
          type="button"
          @click="loadOrder"
          class="px-4 py-2 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-ivory-50 text-xs font-semibold transition"
        >
          重新加载
        </button>
        <RouterLink
          to="/orders"
          class="px-4 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-xs font-medium text-ink-700 transition"
        >
          返回我的门票
        </RouterLink>
      </div>
    </div>
  </div>
</template>
