<script setup lang="ts">
import { ArrowUpRight, ChevronDown, ChevronUp, Compass, CreditCard, QrCode, RotateCcw } from 'lucide-vue-next'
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
    class="xuan-card rounded-2xl transition overflow-hidden"
    :class="
      highlighted
        ? '!border-cinnabar-600 ring-2 ring-cinnabar-600/15'
        : 'hover:border-ivory-400'
    "
  >
    <div class="p-5 sm:p-6">
      <!-- Top Quiet Meta Row -->
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-ivory-200 text-xs">
        <div class="text-ink-400 tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            单号 <span class="font-mono font-medium text-ink-700">{{ order.orderNo }}</span>
          </span>
          <span class="text-ivory-300">·</span>
          <span>{{ formatDateTime(order.createdAt) }}</span>
        </div>
        <span
          class="px-2.5 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap"
          :class="getOrderStatusBadgeClass(order.status)"
        >
          {{ getOrderStatusLabel(order) }}
        </span>
      </div>

      <!-- Main Body + Disciplined Action Hierarchy -->
      <div class="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div class="space-y-1.5 min-w-0">
          <RouterLink
            :to="`/spots/${order.spotId}`"
            class="group/spot inline-flex items-center gap-1.5 font-serif text-lg sm:text-xl font-bold text-ink-900 hover:text-cinnabar-600 transition tracking-wide"
          >
            <span>{{ order.spotName || `场馆 #${order.spotId}` }}</span>
            <ArrowUpRight class="w-4 h-4 text-ink-400 group-hover/spot:text-cinnabar-600 transition shrink-0" />
          </RouterLink>
          <div class="text-xs text-ink-500">
            {{ formatPassType(order) }} · 持票账号 <strong class="text-ink-800">{{ order.visitorName }}</strong>
          </div>
          <div v-if="order.status === 0 && order.expireAt" class="text-xs text-gilt-600 font-medium tabular-nums">
            结算截止：{{ formatDateTime(order.expireAt) }}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 shrink-0">
          <div class="text-left md:text-right mr-1 sm:mr-2">
            <div class="text-[10px] tracking-wider uppercase text-ink-400">实付</div>
            <div
              class="font-serif text-lg font-bold tabular-nums"
              :class="isFreeAmount(order.payAmount) ? 'text-bronze-700' : 'text-cinnabar-600'"
            >
              {{ formatPrice(order.payAmount) }}
            </div>
          </div>

          <!-- Single Primary Action -->
          <button
            v-if="order.status === 0"
            type="button"
            @click="emit('pay', order.orderNo)"
            class="px-4 py-2 rounded-lg bg-cinnabar-600 hover:bg-cinnabar-700 text-ivory-50 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
          >
            <CreditCard class="w-3.5 h-3.5" />
            前往结算
          </button>

          <button
            v-else-if="(order.status === 1 || order.status === 4) && order.virtualTourEnabled"
            type="button"
            @click="emit('enter-tour', order.spotId)"
            class="px-4 py-2 rounded-lg bg-ink-900 hover:bg-ink-800 text-gilt-100 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap border border-gilt-500/30"
          >
            <Compass class="w-3.5 h-3.5 text-gilt-300" />
            步入 3D 展馆
          </button>

          <!-- Secondary Outline Action: Ticket Stub Toggle -->
          <button
            v-if="ticket"
            type="button"
            @click="emit('toggle-ticket', order.orderNo)"
            class="px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition whitespace-nowrap"
            :class="
              expanded
                ? 'bg-ivory-200 border-ivory-400 text-ink-900'
                : 'bg-ivory-50 border-ivory-300 text-ink-700 hover:border-ink-500 hover:text-ink-900'
            "
          >
            <QrCode class="w-3.5 h-3.5" />
            <span>{{ expanded ? '收起票根' : '数字票根' }}</span>
            <ChevronUp v-if="expanded" class="w-3.5 h-3.5" />
            <ChevronDown v-else class="w-3.5 h-3.5" />
          </button>

          <!-- Quiet Ghost Action: Cancel / Refund -->
          <button
            v-if="order.status === 0 || order.status === 1"
            type="button"
            :disabled="processing"
            @click="emit('cancel-or-refund', order)"
            class="px-3 py-2 rounded-lg text-ink-500 hover:text-cinnabar-600 hover:bg-cinnabar-50 text-xs font-medium inline-flex items-center gap-1 transition whitespace-nowrap"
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
