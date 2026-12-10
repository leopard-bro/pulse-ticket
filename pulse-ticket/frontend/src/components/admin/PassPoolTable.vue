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

function stockRatio(spot: SpotDetailVO): number {
  const total = spot.totalStock ?? 0
  if (total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round(((spot.availableStock ?? 0) / total) * 100)))
}
</script>

<template>
  <div class="lg:col-span-7 xuan-card rounded-2xl p-6">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-ivory-200">
      <h2 class="font-serif text-base font-bold text-ink-900">各场馆 3D 数字票池（共 {{ pools.length }} 个）</h2>
      <RouterLink to="/admin#monitor" class="text-xs text-cinnabar-600 hover:text-cinnabar-700 hover:underline font-medium">
        查看历史对账日志 →
      </RouterLink>
    </div>

    <div v-if="loading" class="h-48 animate-pulse bg-ivory-200/70 rounded-xl"></div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-ivory-100 text-ink-500 border-y border-ivory-300/80">
          <tr>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">场馆</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">余票 / 总量</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">售价</th>
            <th class="py-2.5 px-3 text-right whitespace-nowrap font-medium">运维操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-ivory-200">
          <tr
            v-for="spot in pools"
            :key="spot.id"
            @click="emit('select-spot', spot.id)"
            class="cursor-pointer transition"
            :class="selectedSpotId === spot.id ? 'bg-cinnabar-50/55' : 'hover:bg-ivory-100/70'"
          >
            <td class="py-3.5 px-3 whitespace-nowrap">
              <div class="font-serif font-bold text-sm text-ink-900 flex items-center gap-1.5">
                <span>{{ spot.name }}</span>
                <span
                  v-if="spot.virtualTourEnabled"
                  class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gilt-100 text-gilt-600 border border-gilt-200 font-sans text-[10px] font-semibold"
                >
                  <Compass class="w-2.5 h-2.5" />
                  3D
                </span>
              </div>
              <div class="text-[11px] text-ink-400 mt-0.5">
                {{ spot.city }} · 票池 #{{ spot.passSlotId }}
              </div>
            </td>
            <td class="py-3.5 px-3 tabular-nums whitespace-nowrap min-w-[130px]">
              <div class="text-ink-600">
                <strong class="text-ink-900">{{ spot.availableStock ?? 0 }}</strong> / {{ spot.totalStock ?? 0 }}
              </div>
              <div class="mt-1.5 h-1.5 w-24 bg-ivory-200 rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full transition-all"
                  :class="stockRatio(spot) > 25 ? 'bg-bronze-600' : 'bg-cinnabar-600'"
                  :style="{ width: `${stockRatio(spot)}%` }"
                ></div>
              </div>
            </td>
            <td
              class="py-3.5 px-3 tabular-nums font-serif font-bold text-sm whitespace-nowrap"
              :class="isFreeAmount(spot.basePrice) ? 'text-bronze-700' : 'text-cinnabar-600'"
            >
              {{ formatPrice(spot.basePrice) }}
            </td>
            <td class="py-3.5 px-2.5 text-right whitespace-nowrap" @click.stop>
              <div class="inline-flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  @click="emit('reconcile', spot)"
                  class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-bronze-50 text-bronze-700 border border-bronze-200 hover:bg-bronze-100 font-medium transition"
                >
                  <ShieldCheck class="w-3 h-3" />
                  对账
                </button>
                <button
                  type="button"
                  @click="emit('warmup', spot)"
                  class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-ivory-100 text-ink-700 border border-ivory-300 hover:border-ink-500 font-medium transition"
                  title="从数据库重新同步该场馆 Redis 票池缓存"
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

    <div class="mt-4 pt-3.5 border-t border-ivory-200 flex items-center gap-1.5 text-[11px] text-ink-500">
      <CheckCircle2 class="w-3.5 h-3.5 text-bronze-600 shrink-0" />
      点击列表行可快速载入左侧配置；对账实时校验 MySQL 余票 + 有效订单数 == 总放票量并与 Redis 票池比对留痕。
    </div>
  </div>
</template>
