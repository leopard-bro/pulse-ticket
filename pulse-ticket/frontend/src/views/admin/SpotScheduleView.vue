<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { adminApi, spotApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { SlotAvailabilityVO, SpotDetailVO } from '@/types/api'
import { Flame, CalendarPlus, CheckCircle2, ShieldCheck } from 'lucide-vue-next'

const toast = useToastStore()
const spots = ref<SpotDetailVO[]>([])
const selectedSpotId = ref<number>(1)
const slots = ref<SlotAvailabilityVO[]>([])
const loadingSlots = ref(false)
const scheduling = ref(false)

const today = new Date()
const plusDays = (n: number) => {
  const d = new Date(today.getTime() + n * 86400000)
  return d.toISOString().slice(0, 10)
}

const batchForm = reactive({
  startDate: plusDays(1),
  endDate: plusDays(7),
  totalStock: 200,
  autoWarmup: true
})

async function loadSpots() {
  try {
    spots.value = await adminApi.listAllSpots()
    if (spots.value.length > 0 && !spots.value.some((s) => s.id === selectedSpotId.value)) {
      selectedSpotId.value = spots.value[0].id
    }
    await loadSlots()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载景区失败')
  }
}

async function loadSlots() {
  if (!selectedSpotId.value) return
  loadingSlots.value = true
  try {
    slots.value = await spotApi.slots(selectedSpotId.value, {
      startDate: plusDays(0),
      endDate: plusDays(14)
    })
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载场次失败')
  } finally {
    loadingSlots.value = false
  }
}

async function handleBatchSchedule() {
  scheduling.value = true
  try {
    const res = await adminApi.batchScheduleSlots({
      spotId: selectedSpotId.value,
      startDate: batchForm.startDate,
      endDate: batchForm.endDate,
      totalStock: batchForm.totalStock,
      autoWarmup: batchForm.autoWarmup
    })
    toast.success(`批量排期完成：新建 ${res.createdCount} 个场次（已自动跳过闭馆日）`)
    await loadSlots()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '批量排期失败')
  } finally {
    scheduling.value = false
  }
}

async function handleWarmup(slotId: number) {
  try {
    const res = await adminApi.warmupSlot(slotId)
    toast.success(`场次 #${res.slotId} 已预热至 Redis（可用库存 ${res.warmedStock} 张）`)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '预热失败')
  }
}

async function handleReconcile(slotId: number) {
  try {
    const log = await adminApi.reconcileSlot(slotId)
    if (log.consistent === 1) {
      toast.success(`场次 #${slotId} 对账通过：${log.detail}`)
    } else {
      toast.error(`场次 #${slotId} 对账异常：${log.detail}`)
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '对账失败')
  }
}

onMounted(loadSpots)
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="font-serif text-2xl font-bold text-ink-900">景区放票排期与 Redis 库存预热</h1>
      <p class="text-xs text-slate-500 mt-1">支持按日期区间自动跳过闭馆星期批量放票、一键预热库存进 Redis 票池及触发零超卖对账</p>
    </div>

    <!-- Spot Selector + Batch Scheduler -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 class="text-sm font-bold text-ink-900 flex items-center gap-1.5">
          <CalendarPlus class="w-4 h-4 text-cinnabar-600" />
          批量排期放票
        </h2>

        <div>
          <label class="block text-xs text-slate-500 mb-1">目标景区</label>
          <select
            v-model="selectedSpotId"
            @change="loadSlots"
            class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option v-for="s in spots" :key="s.id" :value="s.id">
              #{{ s.id }} {{ s.name }}（{{ s.city }} · 闭馆日: {{ s.closedDays || '无' }}）
            </option>
          </select>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-slate-500 mb-1">开始日期</label>
            <input v-model="batchForm.startDate" type="date" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-slate-500 mb-1">结束日期</label>
            <input v-model="batchForm.endDate" type="date" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
        </div>

        <div>
          <label class="block text-xs text-slate-500 mb-1">单场次放票量（上/下午场各放此数量）</label>
          <input v-model.number="batchForm.totalStock" type="number" min="1" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>

        <label class="flex items-center gap-2 text-xs text-slate-600">
          <input v-model="batchForm.autoWarmup" type="checkbox" class="accent-cinnabar-600" />
          排期后自动预热进 Redis（seckill:stock:{slotId}）
        </label>

        <button
          @click="handleBatchSchedule"
          :disabled="scheduling"
          class="w-full py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-sm font-semibold shadow-sm transition"
        >
          {{ scheduling ? '批量排期中...' : '一键批量排期放票' }}
        </button>
      </div>

      <!-- Slots Table -->
      <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-sm font-bold text-ink-900">近 14 天已排期场次（共 {{ slots.length }} 场）</h2>
          <span class="text-xs text-slate-400">支持单场次独立预热与守恒对账</span>
        </div>

        <div v-if="loadingSlots" class="h-48 animate-pulse bg-slate-100 rounded-xl"></div>

        <div v-else class="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead class="sticky top-0 bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3">ID</th>
                <th class="py-2.5 px-3">游览日期 / 时段</th>
                <th class="py-2.5 px-3">余票 / 总量</th>
                <th class="py-2.5 px-3">售价</th>
                <th class="py-2.5 px-3 text-right">运维操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="slot in slots" :key="slot.slotId" class="hover:bg-slate-50">
                <td class="py-2.5 px-3 font-mono text-slate-500">#{{ slot.slotId }}</td>
                <td class="py-2.5 px-3 tabular-nums">
                  <div class="font-medium text-ink-900">{{ slot.playDate }}</div>
                  <div class="text-slate-500">{{ slot.timeSlotLabel }}</div>
                </td>
                <td class="py-2.5 px-3 tabular-nums">
                  <strong class="text-ink-900">{{ slot.availableStock }}</strong> / {{ slot.totalStock }}
                </td>
                <td class="py-2.5 px-3 tabular-nums text-cinnabar-600 font-semibold">¥{{ Number(slot.price).toFixed(2) }}</td>
                <td class="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    @click="handleWarmup(slot.slotId)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 font-medium"
                  >
                    <Flame class="w-3 h-3" />
                    预热 Redis
                  </button>
                  <button
                    @click="handleReconcile(slot.slotId)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
                  >
                    <ShieldCheck class="w-3 h-3" />
                    对账
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="mt-3 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500">
          <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600" />
          对账将校验 MySQL 余票 + 有效订单数 == 总放票量，并与 Redis 实时库存比对留痕。
        </div>
      </div>
    </div>
  </div>
</template>
