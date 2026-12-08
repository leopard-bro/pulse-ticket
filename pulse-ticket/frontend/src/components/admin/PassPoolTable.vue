<script setup lang="ts">
import { CheckCircle2, Compass, RefreshCw, ShieldCheck } from 'lucide-vue-next'
import { formatPrice, isFreeAmount } from '@/utils/formatters'
import type { SpotDetailVO } from '@/types/spot'

defineProps<{
  pools: SpotDetailVO[]
  selectedSpotId: number
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'select-spot', spotId: number): void
  (e: 'reconcile', spot: SpotDetailVO): void
  (e: 'warmup', spot: SpotDetailVO): void
}>()
</script>

<template>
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
            @click="emit('select-spot', spot.id)"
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
              :class="isFreeAmount(spot.basePrice) ? 'text-emerald-700' : 'text-cinnabar-600'"
            >
              {{ formatPrice(spot.basePrice) }}
            </td>
            <td class="py-3 px-2.5 text-right whitespace-nowrap" @click.stop>
              <div class="inline-flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  @click="emit('reconcile', spot)"
                  class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
                >
                  <ShieldCheck class="w-3 h-3" />
                  对账
                </button>
                <button
                  type="button"
                  @click="emit('warmup', spot)"
                  class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 font-medium"
                  title="从数据库重新同步该景点 Redis 票池缓存"
                >
                  <RefreshCw class="w-3 h-3" />
                  同步缓存
                </button>
              </div>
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
</template>
