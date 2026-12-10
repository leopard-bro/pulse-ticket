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
  <div class="relative border-t border-dashed border-ivory-400 bg-ivory-100/85 px-5 sm:px-6 py-5 flex flex-col sm:flex-row items-center gap-6">
    <!-- Subtle side perforation notches -->
    <div class="hidden sm:block absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-ivory-100 border-r border-ivory-300"></div>
    <div class="hidden sm:block absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full bg-ivory-100 border-l border-ivory-300"></div>

    <QrCodeCanvas :value="ticket.ticketCode" :size="112" :dimmed="ticket.ticketStatus === 2" />

    <div class="flex-1 min-w-0 space-y-2.5 text-xs w-full">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-[10px] tracking-[0.2em] uppercase text-gilt-600 font-semibold">
            Commemorative Digital Stub
          </div>
          <span class="font-serif font-bold text-ink-900 text-sm">3D 虚拟参观数字纪念票根</span>
        </div>
        <span
          class="px-2.5 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap"
          :class="
            ticket.ticketStatus === 2
              ? 'bg-ivory-200 text-ink-500 border border-ivory-300'
              : 'seal-outline'
          "
        >
          {{ ticket.ticketStatus === 2 ? '已作废' : '永久有效' }}
        </span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-ink-600 pt-1">
        <div>
          持票账号：<strong class="text-ink-900">{{ ticket.visitorName }}</strong>
          <span
            v-if="ticket.idCardMasked && ticket.idCardMasked.startsWith('@')"
            class="ml-1.5 text-ink-400"
          >
            {{ ticket.idCardMasked }}
          </span>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <span>票号：</span>
          <code class="font-mono font-bold text-xs sm:text-sm text-cinnabar-700 bg-cinnabar-50 border border-cinnabar-200/70 px-2 py-0.5 rounded">
            {{ ticket.ticketCode }}
          </code>
          <button
            type="button"
            @click="emit('copy-code', ticket.ticketCode)"
            class="p-1 rounded hover:bg-ivory-200 text-ink-500 hover:text-ink-900 transition"
            title="复制数字票号"
            aria-label="复制数字票号"
          >
            <Copy class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div class="text-[11px] text-ink-500">
        {{
          ticket.ticketStatus === 2
            ? '该纪念票根已随退票作废，账号申领名额已释放。'
            : '凭本人登录账号即可随时进入该场馆 Web3D 虚拟展馆漫游，不限日期与游览时段。'
        }}
      </div>
    </div>
  </div>
</template>
