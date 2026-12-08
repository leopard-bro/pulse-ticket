<script setup lang="ts">
import { AlertTriangle, MailCheck, Ticket } from 'lucide-vue-next'
import type { DashboardOverviewVO } from '@/types/admin'

defineProps<{
  overview: DashboardOverviewVO
}>()
</script>

<template>
  <div class="space-y-6">
    <!-- Order KPIs -->
    <div>
      <h2 class="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-1.5">
        <Ticket class="w-4 h-4 text-cinnabar-600" />
        票务订单全生命周期指标
      </h2>
      <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">累计总订单</div>
          <div class="text-2xl font-bold text-ink-900 mt-1.5 tabular-nums">{{ overview.totalOrders }}</div>
        </div>
        <div class="bg-white rounded-2xl border border-amber-200 p-4 shadow-sm">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-medium text-amber-700">待支付</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 font-mono">状态 0</span>
          </div>
          <div class="text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">{{ overview.unpaidOrders }}</div>
        </div>
        <div class="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-medium text-emerald-700">已生效门票</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 font-mono">状态 1</span>
          </div>
          <div class="text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums">{{ overview.paidOrders }}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-medium text-slate-600">已退票</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono">状态 3</span>
          </div>
          <div class="text-2xl font-bold text-slate-700 mt-1.5 tabular-nums">{{ overview.refundedOrders }}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-medium text-slate-500">超时关闭</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono">状态 2</span>
          </div>
          <div class="text-2xl font-bold text-slate-500 mt-1.5 tabular-nums">{{ overview.closedOrders }}</div>
        </div>
      </div>
    </div>

    <!-- Outbox KPIs -->
    <div>
      <h2 class="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-1.5">
        <MailCheck class="w-4 h-4 text-cinnabar-600" />
        RabbitMQ 本地消息表（Outbox）健康度
      </h2>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="text-xs text-slate-500">待确认 / 待补偿重试 (status=0)</div>
          <div class="text-3xl font-bold text-amber-600 mt-1 tabular-nums">{{ overview.outboxPending }}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="text-xs text-slate-500">Broker 已 Confirm 确认 (status=1)</div>
          <div class="text-3xl font-bold text-emerald-600 mt-1 tabular-nums">{{ overview.outboxConfirmed }}</div>
        </div>
        <div class="bg-white rounded-2xl border border-red-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div class="text-xs text-red-700">超重试上限需人工介入 (status=2)</div>
            <div class="text-3xl font-bold text-red-600 mt-1 tabular-nums">{{ overview.outboxFailed }}</div>
          </div>
          <AlertTriangle v-if="overview.outboxFailed > 0" class="w-8 h-8 text-red-500" />
        </div>
      </div>
    </div>
  </div>
</template>
