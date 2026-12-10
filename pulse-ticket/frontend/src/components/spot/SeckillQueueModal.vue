<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, CheckCircle2, Compass, CreditCard, Loader2, Ticket, X } from 'lucide-vue-next'

const props = defineProps<{
  open: boolean
  orderNo: string
  status: string
  message: string
  pollExhausted: boolean
  spotName?: string
  virtualTourEnabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'go-orders', highlight: boolean): void
  (e: 'go-cashier'): void
  (e: 'enter-tour'): void
}>()

const isFailed = computed(() => props.status === 'FAILED' || props.status === 'CLOSED_TIMEOUT')
const isPaid = computed(() => props.status === 'PAID')
const isUnpaid = computed(() => props.status === 'UNPAID')
const canDismiss = computed(() => isPaid.value || isFailed.value || props.pollExhausted)
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 bg-ink-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    @click.self="canDismiss && emit('close')"
  >
    <div class="relative bg-ivory-50 rounded-2xl max-w-md w-full p-7 text-center shadow-curatorial-lg border border-ivory-300">
      <button
        v-if="canDismiss"
        type="button"
        @click="emit('close')"
        aria-label="关闭弹窗"
        class="absolute top-4 right-4 p-1.5 rounded-lg text-ink-400 hover:text-ink-900 hover:bg-ivory-200/70 transition"
      >
        <X class="w-4 h-4" />
      </button>

      <!-- Status Icon -->
      <div
        class="w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center border"
        :class="
          isPaid || isUnpaid
            ? 'bg-bronze-50 border-bronze-200 text-bronze-600'
            : isFailed
              ? 'bg-cinnabar-50 border-cinnabar-200 text-cinnabar-600'
              : 'bg-gilt-50 border-gilt-200 text-gilt-600'
        "
      >
        <CheckCircle2 v-if="isPaid || isUnpaid" class="w-6 h-6" />
        <AlertCircle v-else-if="isFailed" class="w-6 h-6" />
        <Loader2 v-else class="w-6 h-6 animate-spin" />
      </div>

      <!-- Heading -->
      <h3 class="font-serif text-xl font-bold text-ink-900">
        {{
          isPaid
            ? '数字通票已签发'
            : isUnpaid
              ? '已为您锁定票额'
              : isFailed
                ? '暂未申领成功'
                : pollExhausted
                  ? '订单仍在处理队列中'
                  : '正在为您排队锁定票额'
        }}
      </h3>
      <p class="text-[11px] font-mono text-ink-400 mt-1.5 tabular-nums">
        {{ spotName ? `${spotName} · ` : '' }}单号 {{ orderNo }}
      </p>
      <p class="text-sm text-ink-700 mt-3 leading-relaxed">
        {{ message }}
      </p>

      <!-- Contextual Actions -->
      <div class="mt-6 flex flex-col gap-2.5">
        <!-- Free Pass Issued (PAID): User chooses next step -->
        <template v-if="isPaid">
          <button
            v-if="virtualTourEnabled"
            type="button"
            @click="emit('enter-tour')"
            class="w-full px-5 py-2.5 rounded-xl bg-ink-900 hover:bg-ink-800 text-gilt-100 text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition border border-gilt-500/30"
          >
            <Compass class="w-4 h-4 text-gilt-300" />
            立即步入 3D 虚拟展馆
          </button>
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              @click="emit('go-orders', true)"
              class="px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-100 hover:border-ink-500 text-ink-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
            >
              <Ticket class="w-3.5 h-3.5 text-cinnabar-600" />
              查看数字票根
            </button>
            <button
              type="button"
              @click="emit('close')"
              class="px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-50 hover:bg-ivory-200/70 text-ink-600 text-xs font-medium transition"
            >
              留在场馆页
            </button>
          </div>
        </template>

        <!-- Paid Pass Locked (UNPAID): Auto-redirecting with instant button -->
        <template v-else-if="isUnpaid">
          <button
            type="button"
            @click="emit('go-cashier')"
            class="w-full px-5 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-ivory-50 text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <CreditCard class="w-4 h-4" />
            立即前往结算台
          </button>
        </template>

        <!-- Failed or Timeout: Explicit Dismiss + Secondary Orders Link -->
        <template v-else-if="isFailed">
          <button
            type="button"
            @click="emit('close')"
            class="w-full px-5 py-2.5 rounded-xl bg-ink-900 hover:bg-ink-800 text-ivory-50 text-xs sm:text-sm font-semibold transition"
          >
            关闭并返回场馆详情
          </button>
          <button
            type="button"
            @click="emit('go-orders', false)"
            class="w-full px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-ink-600 text-xs font-medium transition"
          >
            前往我的门票查看记录
          </button>
        </template>

        <!-- Polling in progress / exhausted -->
        <template v-else>
          <div class="flex items-center justify-center gap-2.5">
            <button
              v-if="pollExhausted"
              type="button"
              @click="emit('close')"
              class="px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-xs font-medium text-ink-700 hover:border-ink-500 transition"
            >
              留在当前页
            </button>
            <button
              type="button"
              @click="emit('go-orders', false)"
              class="px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-100 text-xs font-medium text-ink-800 hover:border-ink-500 transition"
            >
              前往我的门票查看进度
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
