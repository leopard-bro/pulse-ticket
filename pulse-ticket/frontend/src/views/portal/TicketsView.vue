<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ticketApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { ETicketVO } from '@/types/api'
import QrCodeCanvas from '@/components/QrCodeCanvas.vue'
import { Ticket, Copy, CheckCircle2, Compass, Sparkles } from 'lucide-vue-next'

const router = useRouter()
const toast = useToastStore()
const tickets = ref<ETicketVO[]>([])
const loading = ref(true)
const statusFilter = ref<number | undefined>(undefined)

async function loadTickets() {
  loading.value = true
  try {
    tickets.value = await ticketApi.myTickets(statusFilter.value)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载电子票夹失败')
  } finally {
    loading.value = false
  }
}

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toast.success(`已复制核销码：${code}（可粘贴至闸机核销台体验检票）`)
  } catch {
    toast.info(`核销码：${code}`)
  }
}

function statusStyle(status: number): string {
  if (status === 0) return 'bg-emerald-100 text-emerald-800 border-emerald-200'
  if (status === 1) return 'bg-sky-100 text-sky-800 border-sky-200'
  return 'bg-slate-200 text-slate-600 border-slate-300'
}

onMounted(loadTickets)
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900 flex items-center gap-2">
          <Ticket class="w-6 h-6 text-cinnabar-600" />
          我的电子票夹
        </h1>
        <p class="text-xs text-slate-500 mt-1">凭实名二维码或核销码在景区闸机入园；可在运营端「闸机检票台」直接输入核销码测试核销</p>
      </div>

      <div class="flex gap-2">
        <button
          v-for="opt in [
            { label: '全部', val: undefined },
            { label: '待核销', val: 0 },
            { label: '已核销', val: 1 },
            { label: '已作废', val: 2 }
          ]"
          :key="opt.label"
          @click="() => { statusFilter = opt.val; loadTickets() }"
          class="px-3 py-1.5 rounded-full text-xs border transition"
          :class="
            statusFilter === opt.val
              ? 'bg-ink-900 text-white border-ink-900'
              : 'bg-white text-slate-600 border-ivory-300'
          "
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div v-for="n in 2" :key="n" class="bg-white rounded-2xl h-56 border border-ivory-300 animate-pulse"></div>
    </div>

    <div v-else-if="tickets.length === 0" class="bg-white rounded-2xl border border-ivory-300 p-12 text-center text-slate-500 text-sm">
      暂无电子门票，完成预约并支付后将在此展示专属入园二维码。
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div
        v-for="t in tickets"
        :key="t.ticketCode"
        class="bg-white rounded-2xl border border-ivory-300 shadow-sm overflow-hidden flex flex-col"
      >
        <div class="bg-gradient-to-r from-ink-900 to-cinnabar-700 px-5 py-3.5 text-white flex items-center justify-between">
          <div>
            <div class="font-serif text-base font-bold">{{ t.spotName || `景区 #${t.spotId}` }}</div>
            <div class="text-[11px] text-amber-200 tabular-nums">{{ t.playDate }} · {{ t.timeSlotLabel }}</div>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border" :class="statusStyle(t.ticketStatus)">
            {{ t.ticketStatusLabel }}
          </span>
        </div>

        <div class="p-5 flex items-center gap-5 flex-1">
          <QrCodeCanvas :value="t.ticketCode" :size="126" :dimmed="t.ticketStatus !== 0" />

          <div class="flex-1 min-w-0 space-y-2 text-xs">
            <div>
              <div class="text-slate-400">实名出行人</div>
              <div class="text-sm font-bold text-ink-900">{{ t.visitorName }}</div>
              <div class="text-slate-500 tabular-nums">{{ t.idCardMasked }}</div>
            </div>

            <div>
              <div class="text-slate-400">闸机核销码</div>
              <div class="flex items-center gap-1.5 mt-0.5">
                <code class="font-mono font-bold text-sm text-cinnabar-700 bg-cinnabar-50 px-2 py-0.5 rounded">
                  {{ t.ticketCode }}
                </code>
                <button
                  @click="copyCode(t.ticketCode)"
                  class="p-1 rounded hover:bg-ivory-200 text-slate-500"
                  title="复制核销码"
                >
                  <Copy class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div v-if="t.ticketStatus === 1 && t.checkedInAt" class="flex items-center gap-1 text-sky-700 pt-1">
              <CheckCircle2 class="w-3.5 h-3.5" />
              <span>已由 {{ t.checkedInBy }} 于 {{ t.checkedInAt }} 核销</span>
            </div>

            <div v-if="t.ticketStatus === 0 || t.ticketStatus === 1" class="pt-2">
              <button
                v-if="t.virtualTourEnabled"
                @click="router.push(`/spots/${t.spotId}/virtual-tour`)"
                class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-ink-900 to-cinnabar-700 hover:from-ink-800 hover:to-cinnabar-600 text-amber-100 text-xs font-semibold shadow-sm transition"
              >
                <Compass class="w-3.5 h-3.5 text-amber-300" />
                进入 3D 虚拟景点漫游
              </button>
              <span
                v-else
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-ivory-100 border border-ivory-300 text-[11px] text-slate-500"
              >
                <Sparkles class="w-3 h-3 text-slate-400" />
                3D 虚拟建模场景筹备中
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
