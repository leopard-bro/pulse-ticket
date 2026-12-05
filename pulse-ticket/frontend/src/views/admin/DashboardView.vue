<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { adminApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { DashboardOverviewVO, HealthStatusVO } from '@/types/api'
import { RefreshCw, Server, Ticket, MailCheck, AlertTriangle } from 'lucide-vue-next'

const toast = useToastStore()
const overview = ref<DashboardOverviewVO | null>(null)
const health = ref<HealthStatusVO | null>(null)
const loading = ref(true)

async function refresh() {
  loading.value = true
  try {
    const [ov, hl] = await Promise.all([adminApi.overview(), adminApi.health()])
    overview.value = ov
    health.value = hl
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载大盘数据失败')
  } finally {
    loading.value = false
  }
}

onMounted(refresh)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900">系统监控大盘</h1>
        <p class="text-xs text-slate-500 mt-1">实时掌握 MySQL / Redis / RabbitMQ 连通性、票务订单流转与本地消息表状态</p>
      </div>
      <button
        @click="refresh"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
        刷新指标
      </button>
    </div>

    <!-- Middleware Health Cards -->
    <div v-if="health" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div
        v-for="(state, name) in health.components"
        :key="name"
        class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between"
      >
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-ink-800">
            <Server class="w-5 h-5" />
          </div>
          <div>
            <div class="text-xs text-slate-400 uppercase font-medium">{{ name }}</div>
            <div class="text-sm font-bold text-ink-900 mt-0.5">核心基础设施</div>
          </div>
        </div>
        <span
          class="px-3 py-1 rounded-full text-xs font-bold"
          :class="state === 'UP' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'"
        >
          {{ state }}
        </span>
      </div>
    </div>

    <!-- Order KPIs -->
    <div v-if="overview" class="space-y-6">
      <div>
        <h2 class="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-1.5">
          <Ticket class="w-4 h-4 text-cinnabar-600" />
          票务订单全生命周期指标
        </h2>
        <div class="grid grid-cols-2 lg:grid-cols-6 gap-4">
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div class="text-xs text-slate-500">累计总订单</div>
            <div class="text-2xl font-bold text-ink-900 mt-1 tabular-nums">{{ overview.totalOrders }}</div>
          </div>
          <div class="bg-white rounded-2xl border border-amber-200 p-4 shadow-sm">
            <div class="text-xs text-amber-700">待支付 (0)</div>
            <div class="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{{ overview.unpaidOrders }}</div>
          </div>
          <div class="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
            <div class="text-xs text-emerald-700">已出票 (1)</div>
            <div class="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{{ overview.paidOrders }}</div>
          </div>
          <div class="bg-white rounded-2xl border border-sky-200 p-4 shadow-sm">
            <div class="text-xs text-sky-700">已核销入园 (4)</div>
            <div class="text-2xl font-bold text-sky-700 mt-1 tabular-nums">{{ overview.checkedInOrders }}</div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div class="text-xs text-slate-500">已退票 (3)</div>
            <div class="text-2xl font-bold text-slate-700 mt-1 tabular-nums">{{ overview.refundedOrders }}</div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div class="text-xs text-slate-500">超时关闭 (2)</div>
            <div class="text-2xl font-bold text-slate-500 mt-1 tabular-nums">{{ overview.closedOrders }}</div>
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
  </div>
</template>
