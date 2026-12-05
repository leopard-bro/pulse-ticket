<script setup lang="ts">
import { ref } from 'vue'
import { ticketApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { ETicketVO } from '@/types/api'
import { ScanLine, Search, CheckCircle2, ShieldAlert } from 'lucide-vue-next'

const toast = useToastStore()
const ticketCodeInput = ref('')
const inspected = ref<ETicketVO | null>(null)
const loading = ref(false)
const checkingIn = ref(false)

async function handleInspect() {
  const code = ticketCodeInput.value.trim()
  if (!code) {
    toast.error('请输入或扫描电子票核销码')
    return
  }
  loading.value = true
  try {
    inspected.value = await ticketApi.inspect(code)
  } catch (e: unknown) {
    inspected.value = null
    toast.error(e instanceof Error ? e.message : '未查到该电子票')
  } finally {
    loading.value = false
  }
}

async function handleCheckIn() {
  if (!inspected.value) return
  checkingIn.value = true
  try {
    inspected.value = await ticketApi.checkIn(inspected.value.ticketCode)
    toast.success(`核销成功！放行出行人：${inspected.value.visitorName}`)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '核销失败')
  } finally {
    checkingIn.value = false
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto space-y-6">
    <div>
      <h1 class="font-serif text-2xl font-bold text-ink-900 flex items-center gap-2">
        <ScanLine class="w-6 h-6 text-cinnabar-600" />
        景区闸机检票核销台
      </h1>
      <p class="text-xs text-slate-500 mt-1">
        输入或粘贴游客电子票夹中的 <code class="bg-slate-200 px-1.5 py-0.5 rounded">PT...</code> 核销码，查验真伪并执行 CAS 原子核销入园
      </p>
    </div>

    <!-- Input Card -->
    <form @submit.prevent="handleInspect" class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex gap-3">
      <div class="relative flex-1">
        <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          v-model="ticketCodeInput"
          placeholder="扫描或输入电子票核销码，如 PT2026..."
          class="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-cinnabar-500/30 focus:border-cinnabar-500"
        />
      </div>
      <button
        type="submit"
        :disabled="loading"
        class="px-6 py-3 rounded-xl bg-ink-900 hover:bg-ink-800 text-white text-sm font-semibold shrink-0"
      >
        {{ loading ? '查验中...' : '查验真伪' }}
      </button>
    </form>

    <!-- Verification Result -->
    <div v-if="inspected" class="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
      <div
        class="px-6 py-4 flex items-center justify-between text-white"
        :class="
          inspected.ticketStatus === 0
            ? 'bg-emerald-700'
            : inspected.ticketStatus === 1
              ? 'bg-sky-700'
              : 'bg-slate-600'
        "
      >
        <div>
          <div class="font-mono font-bold text-lg tracking-wider">{{ inspected.ticketCode }}</div>
          <div class="text-xs opacity-90">关联订单号：{{ inspected.orderNo }}</div>
        </div>
        <span class="px-3 py-1 rounded-full bg-white/20 text-xs font-bold">
          {{ inspected.ticketStatusLabel }}
        </span>
      </div>

      <div class="p-6 space-y-4">
        <div class="grid grid-cols-2 gap-4 text-sm">
          <div class="p-3.5 rounded-xl bg-slate-50">
            <div class="text-xs text-slate-400">预约场馆</div>
            <div class="font-bold text-ink-900 mt-0.5">{{ inspected.spotName || `#${inspected.spotId}` }}</div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-50">
            <div class="text-xs text-slate-400">场次日期</div>
            <div class="font-bold text-ink-900 mt-0.5 tabular-nums">{{ inspected.playDate }} {{ inspected.timeSlotLabel }}</div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-50">
            <div class="text-xs text-slate-400">实名出行人</div>
            <div class="font-bold text-ink-900 mt-0.5">{{ inspected.visitorName }}</div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-50">
            <div class="text-xs text-slate-400">实名证件（脱敏）</div>
            <div class="font-bold text-ink-900 mt-0.5 tabular-nums">{{ inspected.idCardMasked }}</div>
          </div>
        </div>

        <button
          v-if="inspected.ticketStatus === 0"
          @click="handleCheckIn"
          :disabled="checkingIn"
          class="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base shadow transition flex items-center justify-center gap-2"
        >
          <CheckCircle2 class="w-5 h-5" />
          {{ checkingIn ? '核销入园中...' : '确认核销并开闸放行' }}
        </button>

        <div
          v-else
          class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2"
        >
          <ShieldAlert class="w-4 h-4 text-amber-600 shrink-0" />
          <span v-if="inspected.ticketStatus === 1">
            该票已由检票员 <strong>{{ inspected.checkedInBy }}</strong> 于 {{ inspected.checkedInAt }} 核销，禁止重复入园。
          </span>
          <span v-else>该电子票已随退票作废，禁止入园！</span>
        </div>
      </div>
    </div>
  </div>
</template>
