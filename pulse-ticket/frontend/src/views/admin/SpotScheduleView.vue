<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { adminApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { SpotDetailVO } from '@/types/api'
import { Ticket, CheckCircle2, ShieldCheck, RefreshCw, Compass } from 'lucide-vue-next'

const toast = useToastStore()
const pools = ref<SpotDetailVO[]>([])
const selectedSpotId = ref<number>(1)
const loading = ref(true)
const saving = ref(false)

const form = reactive({
  totalStock: 200,
  price: 60,
  saleStartTime: '',
  saleStatus: 1
})

function syncFormFromSpot(spot: SpotDetailVO | undefined) {
  if (!spot) return
  selectedSpotId.value = spot.id
  form.totalStock = spot.totalStock ?? 200
  form.price = Number(spot.basePrice ?? 0)
  form.saleStatus = spot.saleStatus ?? 1
  if (spot.saleStartTime) {
    const startMs = new Date(spot.saleStartTime.replace(' ', 'T')).getTime()
    // Only prefill datetime-local when saleStartTime is in the future (countdown mode)
    form.saleStartTime = startMs > Date.now() ? spot.saleStartTime.replace(' ', 'T').slice(0, 16) : ''
  } else {
    form.saleStartTime = ''
  }
}

async function loadPools() {
  loading.value = true
  try {
    pools.value = await adminApi.listPassPools()
    const current = pools.value.find((p) => p.id === selectedSpotId.value) || pools.value[0]
    syncFormFromSpot(current)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载景点票池失败')
  } finally {
    loading.value = false
  }
}

function handleSpotSelectChange() {
  const matched = pools.value.find((p) => p.id === selectedSpotId.value)
  syncFormFromSpot(matched)
}

async function handleSavePool() {
  saving.value = true
  try {
    const normalizedSaleStart = form.saleStartTime
      ? form.saleStartTime.length === 16
        ? `${form.saleStartTime}:00`
        : form.saleStartTime
      : undefined

    const updated = await adminApi.updatePassPool(selectedSpotId.value, {
      totalStock: form.totalStock,
      price: form.price,
      saleStartTime: normalizedSaleStart,
      saleStatus: form.saleStatus
    })
    toast.success(`「${updated.name}」数字票池已更新并同步至 Redis（当前余票 ${updated.availableStock} 张）`)
    await loadPools()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '更新票池失败')
  } finally {
    saving.value = false
  }
}

async function handleWarmup(spot: SpotDetailVO) {
  if (!spot.passSlotId) return
  try {
    const res = await adminApi.warmupSlot(spot.passSlotId)
    toast.success(`「${spot.name}」Redis 票池已同步（可用库存 ${res.warmedStock} 张）`)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '同步缓存失败')
  }
}

async function handleReconcile(spot: SpotDetailVO) {
  if (!spot.passSlotId) return
  try {
    const log = await adminApi.reconcileSlot(spot.passSlotId)
    if (log.consistent === 1) {
      toast.success(`「${spot.name}」对账通过：${log.detail}`)
    } else {
      toast.error(`「${spot.name}」对账异常：${log.detail}`)
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '对账失败')
  }
}

onMounted(loadPools)
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="font-serif text-2xl font-bold text-ink-900">3D 景点放票管理</h1>
      <p class="text-xs text-slate-500 mt-1">
        为每个 3D 虚拟景点配置限量数字通票库存、票价与整点开售倒计时（不限游览时段，保存即自动同步 Redis 票池）
      </p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Left: Pass Pool Configuration Form -->
      <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 class="text-sm font-bold text-ink-900 flex items-center gap-1.5">
          <Ticket class="w-4 h-4 text-cinnabar-600" />
          配置景点数字票池
        </h2>

        <div>
          <label class="block text-xs text-slate-500 mb-1">目标景点</label>
          <select
            v-model="selectedSpotId"
            @change="handleSpotSelectChange"
            class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option v-for="s in pools" :key="s.id" :value="s.id">
              #{{ s.id }} {{ s.name }}（{{ s.city }}）
            </option>
          </select>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-slate-500 mb-1">总放票量（张）</label>
            <input
              v-model.number="form.totalStock"
              type="number"
              min="1"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs text-slate-500 mb-1">通票售价（¥，0 为免费）</label>
            <input
              v-model.number="form.price"
              type="number"
              min="0"
              step="0.01"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label class="block text-xs text-slate-500 mb-1">整点开售时间（选填，留空则即刻开售）</label>
          <input
            v-model="form.saleStartTime"
            type="datetime-local"
            class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label class="block text-xs text-slate-500 mb-1">售票状态</label>
          <select v-model.number="form.saleStatus" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
            <option :value="1">开放抢购 / 领取</option>
            <option :value="0">暂停售票</option>
          </select>
        </div>

        <button
          @click="handleSavePool"
          :disabled="saving"
          class="w-full py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition"
        >
          {{ saving ? '保存并同步中...' : '保存放票配置并同步 Redis' }}
        </button>
      </div>

      <!-- Right: Spot Pass Pools Table -->
      <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 class="text-sm font-bold text-ink-900">各景区 3D 数字票池（共 {{ pools.length }} 个）</h2>
          <RouterLink to="/admin#monitor" class="text-xs text-cinnabar-600 hover:underline font-medium">
            查看历史对账日志 →
          </RouterLink>
        </div>

        <div v-if="loading" class="h-48 animate-pulse bg-slate-100 rounded-xl"></div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3 whitespace-nowrap">景区</th>
                <th class="py-2.5 px-3 whitespace-nowrap">余票 / 总量</th>
                <th class="py-2.5 px-3 whitespace-nowrap">售价</th>
                <th class="py-2.5 px-3 text-right whitespace-nowrap">运维操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr
                v-for="spot in pools"
                :key="spot.id"
                @click="syncFormFromSpot(spot)"
                class="cursor-pointer transition"
                :class="selectedSpotId === spot.id ? 'bg-cinnabar-50/40' : 'hover:bg-slate-50'"
              >
                <td class="py-3 px-3 whitespace-nowrap">
                  <div class="font-semibold text-ink-900 flex items-center gap-1.5">
                    <span>{{ spot.name }}</span>
                    <span
                      v-if="spot.virtualTourEnabled"
                      class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold"
                    >
                      <Compass class="w-2.5 h-2.5" />
                      3D
                    </span>
                  </div>
                  <div class="text-[11px] text-slate-400">
                    {{ spot.city }} · 票池 #{{ spot.passSlotId }}
                  </div>
                </td>
                <td class="py-3 px-3 tabular-nums whitespace-nowrap">
                  <strong class="text-ink-900">{{ spot.availableStock ?? 0 }}</strong> / {{ spot.totalStock ?? 0 }}
                </td>
                <td
                  class="py-3 px-3 tabular-nums font-semibold whitespace-nowrap"
                  :class="Number(spot.basePrice) === 0 ? 'text-emerald-700' : 'text-cinnabar-600'"
                >
                  {{ Number(spot.basePrice) === 0 ? '免费' : `¥${Number(spot.basePrice).toFixed(2)}` }}
                </td>
                <td class="py-3 px-3 text-right space-x-1.5 whitespace-nowrap" @click.stop>
                  <button
                    @click="handleReconcile(spot)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
                  >
                    <ShieldCheck class="w-3 h-3" />
                    对账
                  </button>
                  <button
                    @click="handleWarmup(spot)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 font-medium"
                    title="从数据库重新同步该景点 Redis 票池缓存"
                  >
                    <RefreshCw class="w-3 h-3" />
                    同步缓存
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="mt-3 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500">
          <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          点击列表行可快速载入左侧配置；对账实时校验 MySQL 余票 + 有效订单数 == 总放票量并与 Redis 票池比对留痕。
        </div>
      </div>
    </div>
  </div>
</template>
