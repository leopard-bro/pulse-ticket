<script setup lang="ts">
import { Copy } from 'lucide-vue-next'
import QrCodeCanvas from '@/components/common/QrCodeCanvas.vue'
import type { ETicketVO } from '@/types/order'

defineProps<{
  ticket: ETicketVO
}>()

const emit = defineEmits<{
  (e: 'copy-code', code: string): void
}>()
</script>

<template>
  <div class="border-t border-dashed border-ivory-300 bg-ivory-50/90 px-5 py-4 flex flex-col sm:flex-row items-center gap-5">
    <QrCodeCanvas :value="ticket.ticketCode" :size="116" :dimmed="ticket.ticketStatus === 2" />

    <div class="flex-1 min-w-0 space-y-2 text-xs w-full">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-semibold text-ink-900 text-sm">3D 虚拟参观数字纪念票根</span>
        <span
          class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap"
          :class="
            ticket.ticketStatus === 2
              ? 'bg-slate-200 text-slate-600 border-slate-300'
              : 'bg-emerald-100 text-emerald-800 border-emerald-200'
          "
        >
          {{ ticket.ticketStatus === 2 ? '已作废' : '永久有效' }}
        </span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600">
        <div>
          持票账号：<strong class="text-ink-900">{{ ticket.visitorName }}</strong>
          <span
            v-if="ticket.idCardMasked && ticket.idCardMasked.startsWith('@')"
            class="ml-1.5 text-slate-400"
          >
            {{ ticket.idCardMasked }}
          </span>
        </div>
        <div class="flex items-center gap-1.5">
          <span>数字票号：</span>
          <code class="font-mono font-bold text-sm text-cinnabar-700 bg-cinnabar-50 px-2 py-0.5 rounded">
            {{ ticket.ticketCode }}
          </code>
          <button
            type="button"
            @click="emit('copy-code', ticket.ticketCode)"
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
          ticket.ticketStatus === 2
            ? '该门票已随退票作废。'
            : '凭本人登录账号即可无限次进入该景区 3D 虚拟展馆漫游，不限日期与时段。'
        }}
      </div>
    </div>
  </div>
</template>
