<script setup lang="ts">
import { CheckCircle2, Loader2 } from 'lucide-vue-next'

defineProps<{
  open: boolean
  orderNo: string
  status: string
  message: string
}>()

const emit = defineEmits<{
  (e: 'go-orders'): void
}>()
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-white rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl border border-ivory-300">
      <div
        class="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center"
        :class="
          status === 'UNPAID' || status === 'PAID'
            ? 'bg-emerald-100 text-emerald-600'
            : 'bg-cinnabar-50 text-cinnabar-600'
        "
      >
        <CheckCircle2 v-if="status === 'UNPAID' || status === 'PAID'" class="w-7 h-7" />
        <Loader2 v-else class="w-7 h-7 animate-spin" />
      </div>
      <h3 class="font-serif text-lg font-bold text-ink-900">
        {{
          status === 'PAID'
            ? '免费领票成功！'
            : status === 'UNPAID'
              ? '锁定门票成功！'
              : '抢票排队受理中'
        }}
      </h3>
      <p class="text-xs text-slate-500 mt-1 tabular-nums">订单号：{{ orderNo }}</p>
      <p class="text-sm text-slate-700 mt-3">{{ message }}</p>
      <div class="mt-5 flex justify-center gap-2">
        <button
          v-if="status !== 'UNPAID' && status !== 'PAID'"
          type="button"
          @click="emit('go-orders')"
          class="px-4 py-2 rounded-xl border border-ivory-300 text-xs font-medium text-slate-700 hover:bg-ivory-100"
        >
          前往我的门票查看
        </button>
      </div>
    </div>
  </div>
</template>
