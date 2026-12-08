<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, CheckCircle2, Clock, Compass, CreditCard, ShieldCheck } from 'lucide-vue-next'
import { getErrorMessage, orderApi, paymentApi } from '@/api'
import { useToastStore } from '@/stores/toast'
import { formatCountdown, parseServerDateTime } from '@/utils/datetime'
import { formatPassType, formatPrice } from '@/utils/formatters'
import type { ETicketVO, OrderVO } from '@/types/order'
import QrCodeCanvas from '@/components/common/QrCodeCanvas.vue'

const route = useRoute()
const router = useRouter()
const toast = useToastStore()

const orderNo = computed(() => String(route.params.orderNo))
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

async function loadOrder() {
  loading.value = true
  issuedTicket.value = null
  stopCountdown()
  try {
    order.value = await orderApi.detail(orderNo.value)
    const expireMs = parseServerDateTime(order.value.expireAt)
    if (expireMs !== null) {
      hasExpiry.value = true
      remainingSeconds.value = Math.max(0, Math.floor((expireMs - Date.now()) / 1000))
      if (order.value.status === 0 && remainingSeconds.value > 0) {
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
    toast.success('支付回调验签通过，电子门票已签发！')
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '模拟支付失败'))
  } finally {
    paying.value = false
  }
}

watch(orderNo, loadOrder)
onMounted(loadOrder)
onUnmounted(stopCountdown)
</script>

<template>
  <div class="max-w-2xl mx-auto px-4 py-10">
    <div v-if="loading" class="bg-white rounded-2xl h-80 border border-ivory-300 animate-pulse"></div>

    <!-- Payment Success & Instant E-Ticket -->
    <div v-else-if="issuedTicket" class="bg-white rounded-2xl border border-emerald-200 shadow-lg p-8 text-center">
      <div class="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-4">
        <CheckCircle2 class="w-8 h-8" />
      </div>
      <h1 class="font-serif text-2xl font-bold text-ink-900">出票成功！</h1>
      <p class="text-sm text-slate-600 mt-1">
        模拟支付网关异步回调 HMAC-SHA256 验签已通过，已为您签发 3D 虚拟参观数字门票
      </p>

      <div class="mt-6 inline-block">
        <QrCodeCanvas :value="issuedTicket.ticketCode" :size="180" />
      </div>

      <div class="mt-4 font-mono text-base font-bold tracking-wider text-ink-900">
        {{ issuedTicket.ticketCode }}
      </div>
      <div class="mt-2 text-xs text-slate-500">
        {{ issuedTicket.spotName }} · 3D 虚拟参观通票（不限时段） · 持票账号：{{ issuedTicket.visitorName }}
      </div>

      <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          v-if="issuedTicket.virtualTourEnabled"
          type="button"
          @click="router.push(`/spots/${issuedTicket.spotId}/virtual-tour`)"
          class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-ink-900 to-cinnabar-700 hover:from-ink-800 hover:to-cinnabar-600 text-amber-100 text-sm font-semibold inline-flex items-center gap-1.5 shadow-md transition"
        >
          <Compass class="w-4 h-4 text-amber-300" />
          立即进入 3D 虚拟景点
        </button>
        <button
          type="button"
          @click="router.push({ path: '/orders', query: { highlight: issuedTicket.orderNo } })"
          class="px-5 py-2.5 rounded-xl bg-cinnabar-600 text-white text-sm font-semibold hover:bg-cinnabar-700 inline-flex items-center gap-1.5"
        >
          查看我的门票
          <ArrowRight class="w-4 h-4" />
        </button>
        <button
          type="button"
          @click="router.push('/')"
          class="px-5 py-2.5 rounded-xl border border-ivory-300 text-slate-700 text-sm hover:bg-ivory-100"
        >
          返回景区大厅
        </button>
      </div>
    </div>

    <!-- Cashier Panel -->
    <div v-else-if="order" class="bg-white rounded-2xl border border-ivory-300 shadow-md overflow-hidden">
      <div class="bg-ink-900 text-white px-6 py-5 flex items-center justify-between">
        <div>
          <h1 class="font-serif text-xl font-bold">脉票模拟收银台</h1>
          <p class="text-xs text-slate-300 mt-0.5 tabular-nums">订单号：{{ order.orderNo }}</p>
        </div>
        <div
          v-if="order.status === 0"
          class="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-sm font-mono tabular-nums"
          :class="
            isExpired
              ? 'bg-red-500/20 border-red-400/40 text-red-200'
              : 'bg-amber-500/20 border-amber-400/30 text-amber-200'
          "
        >
          <Clock class="w-4 h-4" />
          {{ isExpired ? '已超时' : countdownText }}
        </div>
      </div>

      <div class="p-6 space-y-6">
        <!-- Order Info -->
        <div class="p-4 rounded-xl bg-ivory-100 space-y-2 text-sm">
          <div class="flex justify-between">
            <span class="text-slate-500">预约场馆</span>
            <span class="font-semibold text-ink-900">{{ order.spotName }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">门票类型</span>
            <span class="text-ink-900">{{ formatPassType(order) }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">持票账号</span>
            <span class="text-ink-900">{{ order.visitorName }}</span>
          </div>
          <div class="flex justify-between pt-2 border-t border-ivory-300 items-baseline">
            <span class="text-slate-600 font-medium">应付金额</span>
            <span class="text-2xl font-bold text-cinnabar-600 tabular-nums">
              {{ formatPrice(order.payAmount) }}
            </span>
          </div>
        </div>

        <div v-if="order.status !== 0" class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          当前订单状态为 <strong>{{ order.statusLabel }}</strong>，无需支付。
        </div>

        <div v-else-if="isExpired" class="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 space-y-3">
          <div>该订单已超过 15 分钟支付时限，系统将自动关闭并释放库存，请重新抢购。</div>
          <button
            type="button"
            @click="router.push(`/spots/${order.spotId}`)"
            class="px-4 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-xs font-semibold"
          >
            返回景点重新购票
          </button>
        </div>

        <template v-else>
          <!-- Channel Selection -->
          <div>
            <h2 class="text-sm font-semibold text-ink-900 mb-3 flex items-center gap-1.5">
              <CreditCard class="w-4 h-4 text-cinnabar-600" />
              选择模拟支付渠道
            </h2>
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                @click="channel = 'MOCK_ALIPAY'"
                class="p-4 rounded-xl border-2 text-left transition"
                :class="channel === 'MOCK_ALIPAY' ? 'border-sky-600 bg-sky-50/50' : 'border-ivory-200 hover:border-ivory-300'"
              >
                <div class="font-semibold text-sm text-ink-900">模拟支付宝</div>
                <div class="text-xs text-slate-500 mt-0.5">MOCK_ALIPAY · 即时回调</div>
              </button>
              <button
                type="button"
                @click="channel = 'MOCK_WECHAT'"
                class="p-4 rounded-xl border-2 text-left transition"
                :class="channel === 'MOCK_WECHAT' ? 'border-emerald-600 bg-emerald-50/50' : 'border-ivory-200 hover:border-ivory-300'"
              >
                <div class="font-semibold text-sm text-ink-900">模拟微信支付</div>
                <div class="text-xs text-slate-500 mt-0.5">MOCK_WECHAT · 即时回调</div>
              </button>
            </div>
          </div>

          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <ShieldCheck class="w-4 h-4 text-emerald-600 shrink-0" />
            点击支付将生成支付流水并模拟第三方支付网关向后端发送带 HMAC-SHA256 签名的异步回调，触发 CAS 原子出票。
          </div>

          <button
            type="button"
            @click="handleMockPay"
            :disabled="paying || isExpired"
            class="w-full py-3.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:opacity-60 text-white font-semibold text-sm shadow transition"
          >
            {{ paying ? '支付回调验签与出票中...' : `确认支付 ${formatPrice(order.payAmount)}` }}
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
