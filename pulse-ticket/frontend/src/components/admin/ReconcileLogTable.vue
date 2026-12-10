<script setup lang="ts">
import { ShieldCheck } from 'lucide-vue-next'
import { formatDateTime } from '@/utils/datetime'
import type { StockReconcileLog } from '@/types/admin'

defineProps<{
  logs: StockReconcileLog[]
  embedded?: boolean
}>()
</script>

<template>
  <div :class="embedded ? '' : 'xuan-card rounded-2xl p-6'">
    <div v-if="!embedded" class="flex flex-wrap items-center justify-between gap-2 mb-4">
      <h2 class="font-serif text-base font-bold text-ink-900 flex items-center gap-2">
        <ShieldCheck class="w-4 h-4 text-bronze-600" />
        Redis ↔ MySQL 库存守恒对账日志（最近 20 条）
      </h2>
      <RouterLink to="/admin/spots" class="text-xs text-cinnabar-600 hover:text-cinnabar-700 hover:underline font-medium">
        前往景点放票触发对账 →
      </RouterLink>
    </div>

    <div v-if="logs.length === 0" class="py-10 text-center text-xs text-ink-500 bg-ivory-100/60 rounded-xl border border-dashed border-ivory-300">
      暂无对账记录，可在「景点放票管理」页面点击任意景点的【对账】触发核验。
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[680px] text-left text-xs">
        <thead class="bg-ivory-100 text-ink-500 border-y border-ivory-300/80">
          <tr>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">票池</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">总量 / DB余票 / Redis余票 / 有效单</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">核验结论</th>
            <th class="py-2.5 px-3 font-medium">对账明细</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">操作人 · 时间</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-ivory-200">
          <tr v-for="log in logs" :key="log.id" class="hover:bg-ivory-100/60 transition">
            <td class="py-3 px-3 font-mono font-medium text-ink-800 whitespace-nowrap">#{{ log.slotId }}</td>
            <td class="py-3 px-3 tabular-nums whitespace-nowrap text-ink-600">
              {{ log.totalStock }} / <strong class="text-ink-900">{{ log.mysqlAvailable }}</strong> /
              {{ log.redisAvailable ?? '未预热' }} / {{ log.activeOrderCount }}
            </td>
            <td class="py-3 px-3 whitespace-nowrap">
              <span
                class="inline-block px-2.5 py-0.5 rounded-md font-semibold whitespace-nowrap border"
                :class="
                  log.consistent === 1
                    ? 'bg-bronze-50 text-bronze-700 border-bronze-200'
                    : 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-200'
                "
              >
                {{ log.consistent === 1 ? '守恒一致' : '存在偏差' }}
              </span>
            </td>
            <td class="py-3 px-3 text-ink-700">{{ log.detail }}</td>
            <td class="py-3 px-3 text-ink-500 tabular-nums whitespace-nowrap">
              {{ log.operator }} · {{ formatDateTime(log.createdAt) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
