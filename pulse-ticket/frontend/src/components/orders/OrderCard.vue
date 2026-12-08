<script setup lang="ts">
import { ChevronDown, ChevronUp, Compass, CreditCard, QrCode, RotateCcw } from 'lucide-vue-next'
import { formatDateTime } from '@/utils/datetime'
import {
  formatPassType,
  formatPrice,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  isFreeAmount
} from '@/utils/formatters'
import type { ETicketVO, OrderVO } from '@/types/order'
import DigitalTicketDrawer from './DigitalTicketDrawer.vue'

defineProps<{
  order: OrderVO
  ticket?: ETicketVO
  highlighted: boolean
  expanded: boolean
  processing: boolean
}>()

const emit = defineEmits<{
  (e: 'pay', orderNo: string): void
  (e: 'enter-tour', spotId: number): void
  (e: 'toggle-ticket', orderNo: string): void
  (e: 'cancel-or-refund', order: OrderVO): void
  (e: 'copy-code', code: string): void
}>()
</script>

<template>
  <div
    class="bg-white rounded-2xl border shadow-sm transition overflow-hidden"
    :class="
      highlighted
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
        <span
          class="px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap"
          :class="getOrderStatusBadgeClass(order.status)"
        >
          {{ getOrderStatusLabel(order) }}
        </span>
      </div>

      <div class="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="space-y-1">
          <h2 class="font-serif text-lg font-bold text-ink-900">
            {{ order.spotName || `景区 #${order.spotId}` }}
          </h2>
          <div class="text-xs text-slate-600">
            {{ formatPassType(order) }} · 持票账号：<strong class="text-ink-900">{{ order.visitorName }}</strong>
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
              :class="isFreeAmount(order.payAmount) ? 'text-emerald-700' : 'text-cinnabar-600'"
            >
              {{ formatPrice(order.payAmount) }}
            </div>
          </div>

          <button
            v-if="order.status === 0"
            type="button"
            @click="emit('pay', order.orderNo)"
            class="px-4 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CreditCard class="w-3.5 h-3.5" />
            去支付
          </button>

          <button
            v-if="(order.status === 1 || order.status === 4) && order.virtualTourEnabled"
            type="button"
            @click="emit('enter-tour', order.spotId)"
            class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-ink-900 to-cinnabar-700 hover:from-ink-800 hover:to-cinnabar-600 text-amber-100 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <Compass class="w-3.5 h-3.5 text-amber-300" />
            进入 3D 实景
          </button>

          <button
            v-if="ticket"
            type="button"
            @click="emit('toggle-ticket', order.orderNo)"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            :class="
              expanded
                ? 'bg-ivory-200 text-ink-900 border border-ivory-300'
                : 'bg-ink-800 hover:bg-ink-900 text-white'
            "
          >
            <QrCode class="w-3.5 h-3.5" />
            <span>{{ expanded ? '收起凭证' : '数字凭证' }}</span>
            <ChevronUp v-if="expanded" class="w-3.5 h-3.5" />
            <ChevronDown v-else class="w-3.5 h-3.5" />
          </button>

          <button
            v-if="order.status === 0 || order.status === 1"
            type="button"
            :disabled="processing"
            @click="emit('cancel-or-refund', order)"
            class="px-3.5 py-2 rounded-xl border border-ivory-300 hover:border-red-400 hover:text-red-700 text-slate-600 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            {{ order.status === 0 ? '取消' : '退票' }}
          </button>
        </div>
      </div>
    </div>

    <DigitalTicketDrawer
      v-if="ticket && expanded"
      :ticket="ticket"
      @copy-code="(code) => emit('copy-code', code)"
    />
  </div>
</template>
