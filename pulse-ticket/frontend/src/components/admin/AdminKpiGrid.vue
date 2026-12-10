<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle, MailCheck, Ticket } from 'lucide-vue-next'
import type { DashboardOverviewVO } from '@/types/admin'

const props = defineProps<{
  overview: DashboardOverviewVO
}>()

const orderSegments = computed(() => {
  const total = Math.max(1, props.overview.totalOrders || 0)
  return [
    {
      label: '已生效',
      count: props.overview.paidOrders,
      pct: Math.round((props.overview.paidOrders / total) * 100),
      barClass: 'bg-bronze-600',
      dotClass: 'bg-bronze-600'
    },
    {
      label: '待结算',
      count: props.overview.unpaidOrders,
      pct: Math.round((props.overview.unpaidOrders / total) * 100),
      barClass: 'bg-gilt-500',
      dotClass: 'bg-gilt-500'
    },
    {
      label: '已退票',
      count: props.overview.refundedOrders,
      pct: Math.round((props.overview.refundedOrders / total) * 100),
      barClass: 'bg-ink-500',
      dotClass: 'bg-ink-500'
    },
    {
      label: '超时关单',
      count: props.overview.closedOrders,
      pct: Math.round((props.overview.closedOrders / total) * 100),
      barClass: 'bg-ivory-400',
      dotClass: 'bg-ivory-400'
    }
  ]
})

const outboxSuccessRate = computed(() => {
  const total =
    (props.overview.outboxPending || 0) +
    (props.overview.outboxConfirmed || 0) +
    (props.overview.outboxFailed || 0)
  if (total === 0) return 100
  return Math.round(((props.overview.outboxConfirmed || 0) / total) * 100)
})
</script>

<template>
  <!-- Compact Side-by-Side KPI Cards (Left 7 cols Orders + Right 5 cols Outbox) -->
  <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
    <!-- Left 7 Cols: Order Lifecycle KPIs -->
    <div class="xl:col-span-7 xuan-card rounded-2xl p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-serif text-base font-bold text-ink-900 flex items-center gap-2">
          <Ticket class="w-4 h-4 text-cinnabar-600" />
          票务订单全周期指标
        </h2>
        <span class="text-xs text-ink-500 tabular-nums">
          累计 <strong class="font-serif text-ink-900 text-sm">{{ overview.totalOrders }}</strong> 笔
        </span>
      </div>

      <!-- Segmented Distribution Bar -->
      <div class="space-y-1.5">
        <div class="h-2 w-full rounded-full bg-ivory-200 overflow-hidden flex">
          <div
            v-for="seg in orderSegments"
            :key="seg.label"
            :style="{ width: `${seg.count > 0 ? Math.max(seg.pct, 2) : 0}%` }"
            :class="seg.barClass"
            class="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
            :title="`${seg.label}: ${seg.count}`"
          ></div>
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-500">
          <span v-for="seg in orderSegments" :key="seg.label" class="inline-flex items-center gap-1.5 tabular-nums">
            <span class="w-2 h-2 rounded-full" :class="seg.dotClass"></span>
            {{ seg.label }} {{ seg.pct }}%
          </span>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="rounded-xl bg-bronze-50/80 border border-bronze-200 p-3.5">
          <div class="text-[11px] font-medium text-bronze-700">已生效通票</div>
          <div class="font-serif text-2xl font-bold text-bronze-700 mt-1 tabular-nums">{{ overview.paidOrders }}</div>
        </div>
        <div class="rounded-xl bg-gilt-50/80 border border-gilt-200 p-3.5">
          <div class="text-[11px] font-medium text-gilt-600">待结算锁票</div>
          <div class="font-serif text-2xl font-bold text-gilt-600 mt-1 tabular-nums">{{ overview.unpaidOrders }}</div>
        </div>
        <div class="rounded-xl bg-ivory-100/80 border border-ivory-300/80 p-3.5">
          <div class="text-[11px] font-medium text-ink-600">已自助退票</div>
          <div class="font-serif text-2xl font-bold text-ink-800 mt-1 tabular-nums">{{ overview.refundedOrders }}</div>
        </div>
        <div class="rounded-xl bg-ivory-100/50 border border-ivory-300/70 p-3.5">
          <div class="text-[11px] font-medium text-ink-500">超时关单</div>
          <div class="font-serif text-2xl font-bold text-ink-500 mt-1 tabular-nums">{{ overview.closedOrders }}</div>
        </div>
      </div>
    </div>

    <!-- Right 5 Cols: Outbox Health -->
    <div class="xl:col-span-5 xuan-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-serif text-base font-bold text-ink-900 flex items-center gap-2">
            <MailCheck class="w-4 h-4 text-cinnabar-600" />
            本地发件箱（Outbox）
          </h2>
          <span class="text-xs font-semibold text-bronze-700 tabular-nums">
            确认率 {{ outboxSuccessRate }}%
          </span>
        </div>

        <div class="h-2 w-full rounded-full bg-ivory-200 overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500"
            :class="overview.outboxFailed > 0 ? 'bg-cinnabar-600' : 'bg-bronze-600'"
            :style="{ width: `${outboxSuccessRate}%` }"
          ></div>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-3">
        <div class="rounded-xl bg-bronze-50/75 border border-bronze-200 p-3.5">
          <div class="text-[11px] text-bronze-700 font-medium">已确认</div>
          <div class="font-serif text-2xl font-bold text-bronze-700 mt-1 tabular-nums">{{ overview.outboxConfirmed }}</div>
        </div>
        <div class="rounded-xl bg-gilt-50/75 border border-gilt-200 p-3.5">
          <div class="text-[11px] text-gilt-600 font-medium">待补偿</div>
          <div class="font-serif text-2xl font-bold text-gilt-600 mt-1 tabular-nums">{{ overview.outboxPending }}</div>
        </div>
        <div class="rounded-xl bg-cinnabar-50/75 border border-cinnabar-200 p-3.5 flex items-center justify-between gap-1">
          <div>
            <div class="text-[11px] text-cinnabar-700 font-medium">需介入</div>
            <div class="font-serif text-2xl font-bold text-cinnabar-600 mt-1 tabular-nums">{{ overview.outboxFailed }}</div>
          </div>
          <AlertTriangle v-if="overview.outboxFailed > 0" class="w-5 h-5 text-cinnabar-600 shrink-0" />
        </div>
      </div>
    </div>
  </div>
</template>
