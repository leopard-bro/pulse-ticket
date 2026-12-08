<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import { adminApi, getErrorMessage } from '@/api'
import { useToastStore } from '@/stores/toast'
import type { DashboardOverviewVO, HealthStatusVO, LocalMessage, StockReconcileLog } from '@/types/admin'
import AdminHealthCards from '@/components/admin/AdminHealthCards.vue'
import AdminKpiGrid from '@/components/admin/AdminKpiGrid.vue'
import ReconcileLogTable from '@/components/admin/ReconcileLogTable.vue'
import OutboxMessageTable from '@/components/admin/OutboxMessageTable.vue'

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
    const [ov, hl, logs, msgs] = await Promise.all([
      adminApi.overview(),
      adminApi.health(),
      adminApi.reconcileLogs(),
      adminApi.outboxMessages()
    ])
    overview.value = ov
    health.value = hl
    reconcileLogs.value = logs
    outboxMessages.value = msgs
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '加载监控数据失败'))
  } finally {
    loading.value = false
  }
}

async function handleRetry(msgId: string) {
  retryingId.value = msgId
  try {
    const res = await adminApi.retryOutbox(msgId)
    toast.success(
      res.dispatched ? `消息 ${msgId} 已重新投递至 RabbitMQ` : `消息 ${msgId} 已重置等待下次补偿`
    )
    await refreshAll()
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '重投失败'))
  } finally {
    retryingId.value = ''
  }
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
        type="button"
        @click="refreshAll"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm whitespace-nowrap shrink-0"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
        刷新监控
      </button>
    </div>

    <AdminHealthCards v-if="health" :health="health" />
    <AdminKpiGrid v-if="overview" :overview="overview" />
    <ReconcileLogTable :logs="reconcileLogs" />
    <OutboxMessageTable :messages="outboxMessages" :retrying-id="retryingId" @retry="handleRetry" />
  </div>
</template>
