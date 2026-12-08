<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { adminApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { formatDateTime } from '@/utils/datetime'
import type { DashboardOverviewVO, HealthStatusVO, LocalMessage, StockReconcileLog } from '@/types/api'
import {
  RefreshCw,
  Server,
  Ticket,
  MailCheck,
  AlertTriangle,
  ShieldCheck,
  RotateCcw
} from 'lucide-vue-next'

const auth = useAuthStore()
const toast = useToastStore()

const overview = ref<DashboardOverviewVO | null>(null)
const health = ref<HealthStatusVO | null>(null)
const reconcileLogs = ref<StockReconcileLog[]>([])
const outboxMessages = ref<LocalMessage[]>([])
const loading = ref(true)
const retryingId = ref('')

async function refreshAll() {
  loading.value = true
  try {
    const basePromises: [Promise<DashboardOverviewVO>, Promise<HealthStatusVO>] = [
      adminApi.overview(),
      adminApi.health()
    ]
    const [ov, hl] = await Promise.all(basePromises)
    overview.value = ov
    health.value = hl

    if (auth.isAdmin) {
      const [logs, msgs] = await Promise.all([
        adminApi.reconcileLogs(),
        adminApi.outboxMessages()
      ])
      reconcileLogs.value = logs
      outboxMessages.value = msgs
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载监控数据失败')
  } finally {
    loading.value = false
  }
}

async function handleRetry(msgId: string) {
  retryingId.value = msgId
  try {
    const res = await adminApi.retryOutbox(msgId)
    toast.success(res.dispatched ? `消息 ${msgId} 已重新投递至 RabbitMQ` : `消息 ${msgId} 已重置等待下次补偿`)
    await refreshAll()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '重投失败')
  } finally {
    retryingId.value = ''
  }
}

function outboxStatusLabel(s: number): string {
  if (s === 0) return '待确认/待重试'
  if (s === 1) return 'Broker 已确认'
  return '失败待人工介入'
}

onMounted(refreshAll)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900">系统监控与一致性中心</h1>
        <p class="text-xs text-slate-500 mt-1">
          实时掌握 MySQL / Redis / RabbitMQ 健康度、票务订单流转、库存守恒对账日志与本地消息表（Outbox）
        </p>
      </div>
      <button
        @click="refreshAll"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm whitespace-nowrap shrink-0"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
        刷新监控
      </button>
    </div>

    <!-- Middleware Health Cards -->
    <div v-if="health" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div
        v-for="(state, name) in health.components"
        :key="name"
        class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-ink-800 shrink-0">
            <Server class="w-5 h-5" />
          </div>
          <div class="min-w-0">
            <div class="text-xs text-slate-400 uppercase font-medium">{{ name }}</div>
            <div class="text-sm font-bold text-ink-900 mt-0.5 whitespace-nowrap">核心基础设施</div>
          </div>
        </div>
        <span
          class="px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0"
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

    <!-- Admin-only Consistency Audit & Outbox Detail Tables -->
    <template v-if="auth.isAdmin">
      <!-- Reconcile Logs Table -->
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

        <div v-if="reconcileLogs.length === 0" class="py-8 text-center text-xs text-slate-500">
          暂无对账记录，可在「景点放票管理」页面点击任意景点的【对账】触发核验。
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[680px] text-left text-xs">
            <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3 whitespace-nowrap">场次 ID</th>
                <th class="py-2.5 px-3 whitespace-nowrap">总票 / DB余票 / Redis余票 / 有效单</th>
                <th class="py-2.5 px-3 whitespace-nowrap">结果</th>
                <th class="py-2.5 px-3">结论明细</th>
                <th class="py-2.5 px-3 whitespace-nowrap">操作人 / 时间</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="log in reconcileLogs" :key="log.id">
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

      <!-- Outbox Messages Table -->
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <h2 class="text-sm font-bold text-ink-900 mb-3">本地消息发件箱（t_local_message）最近 30 条</h2>

        <div v-if="outboxMessages.length === 0" class="py-8 text-center text-xs text-slate-500">
          当前暂无本地消息记录。
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[720px] text-left text-xs">
            <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3 whitespace-nowrap">消息 ID</th>
                <th class="py-2.5 px-3 whitespace-nowrap">业务类型 / 路由</th>
                <th class="py-2.5 px-3 whitespace-nowrap">状态</th>
                <th class="py-2.5 px-3 whitespace-nowrap">重试</th>
                <th class="py-2.5 px-3">说明 / 失败原因</th>
                <th class="py-2.5 px-3 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="msg in outboxMessages" :key="msg.msgId">
                <td class="py-2.5 px-3 font-mono font-medium text-ink-900 whitespace-nowrap">{{ msg.msgId }}</td>
                <td class="py-2.5 px-3">
                  <div class="font-medium whitespace-nowrap">{{ msg.bizType }}</div>
                  <div class="text-slate-400 whitespace-nowrap">{{ msg.exchangeName }} → {{ msg.routingKey }}</div>
                </td>
                <td class="py-2.5 px-3 whitespace-nowrap">
                  <span
                    class="inline-block px-2 py-0.5 rounded-full font-semibold whitespace-nowrap"
                    :class="
                      msg.status === 1
                        ? 'bg-emerald-100 text-emerald-800'
                        : msg.status === 0
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-700'
                    "
                  >
                    {{ outboxStatusLabel(msg.status) }}
                  </span>
                </td>
                <td class="py-2.5 px-3 tabular-nums whitespace-nowrap">{{ msg.retryCount }}</td>
                <td class="py-2.5 px-3 text-slate-500 max-w-xs truncate">{{ msg.errorReason || '正常' }}</td>
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                  <button
                    v-if="msg.status !== 1"
                    :disabled="retryingId === msg.msgId"
                    @click="handleRetry(msg.msgId)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-ink-900 text-white hover:bg-ink-800 font-medium whitespace-nowrap"
                  >
                    <RotateCcw class="w-3 h-3" />
                    手动重投
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
