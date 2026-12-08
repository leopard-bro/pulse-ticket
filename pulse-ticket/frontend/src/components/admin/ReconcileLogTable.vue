<script setup lang="ts">
import { ShieldCheck } from 'lucide-vue-next'
import { formatDateTime } from '@/utils/datetime'
import type { StockReconcileLog } from '@/types/admin'

defineProps<{
  logs: StockReconcileLog[]
}>()
</script>

<template>
  <div id="monitor" class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h2 class="text-sm font-bold text-ink-900 flex items-center gap-1.5">
        <ShieldCheck class="w-4 h-4 text-emerald-600" />
        Redis ↔ MySQL 库存守恒对账日志（最近 20 条）
      </h2>
      <RouterLink to="/admin/spots" class="text-xs text-cinnabar-600 hover:underline font-medium">
        前往景点放票触发对账 →
      </RouterLink>
    </div>

    <div v-if="logs.length === 0" class="py-8 text-center text-xs text-slate-500">
      暂无对账记录，可在「景点放票管理」页面点击任意景点的【对账】触发核验。
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[680px] text-left text-xs">
        <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
          <tr>
            <th class="py-2.5 px-3 whitespace-nowrap">票池 ID</th>
            <th class="py-2.5 px-3 whitespace-nowrap">总票 / DB余票 / Redis余票 / 有效单</th>
            <th class="py-2.5 px-3 whitespace-nowrap">结果</th>
            <th class="py-2.5 px-3">结论明细</th>
            <th class="py-2.5 px-3 whitespace-nowrap">操作人 / 时间</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="log in logs" :key="log.id">
            <td class="py-2.5 px-3 font-mono whitespace-nowrap">#{{ log.slotId }}</td>
            <td class="py-2.5 px-3 tabular-nums whitespace-nowrap">
              {{ log.totalStock }} / <strong>{{ log.mysqlAvailable }}</strong> /
              {{ log.redisAvailable ?? '未预热' }} / {{ log.activeOrderCount }}
            </td>
            <td class="py-2.5 px-3 whitespace-nowrap">
              <span
                class="inline-block px-2 py-0.5 rounded-full font-semibold whitespace-nowrap"
                :class="log.consistent === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'"
              >
                {{ log.consistent === 1 ? '一致' : '异常' }}
              </span>
            </td>
            <td class="py-2.5 px-3 text-slate-600">{{ log.detail }}</td>
            <td class="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
              {{ log.operator }} · {{ formatDateTime(log.createdAt) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
