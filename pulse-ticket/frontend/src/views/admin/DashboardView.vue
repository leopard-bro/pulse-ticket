<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { MailCheck, RefreshCw, ShieldCheck } from 'lucide-vue-next'
import { adminApi, getErrorMessage } from '@/api'
import { useToastStore } from '@/stores/toast'
import type { DashboardOverviewVO, HealthStatusVO, LocalMessage, StockReconcileLog } from '@/types/admin'
import AdminHealthCards from '@/components/admin/AdminHealthCards.vue'
import AdminKpiGrid from '@/components/admin/AdminKpiGrid.vue'
import ReconcileLogTable from '@/components/admin/ReconcileLogTable.vue'
import OutboxMessageTable from '@/components/admin/OutboxMessageTable.vue'

const route = useRoute()
const toast = useToastStore()

const overview = ref<DashboardOverviewVO | null>(null)
const health = ref<HealthStatusVO | null>(null)
const reconcileLogs = ref<StockReconcileLog[]>([])
const outboxMessages = ref<LocalMessage[]>([])
const activeLogTab = ref<'reconcile' | 'outbox'>('reconcile')
const loading = ref(true)
const retryingId = ref('')

const inconsistentCount = computed(() =>
  reconcileLogs.value.filter((log) => log.consistent !== 1).length
)
const alertOutboxCount = computed(() =>
  outboxMessages.value.filter((msg) => msg.status !== 1).length
)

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

watch(
  () => route.hash,
  (hash) => {
    if (hash === '#monitor') {
      activeLogTab.value = 'reconcile'
    } else if (hash === '#outbox') {
      activeLogTab.value = 'outbox'
    }
  },
  { immediate: true }
)

onMounted(refreshAll)
</script>

<template>
  <div class="space-y-6 animate-fade-up">
    <div class="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-ivory-300">
      <div>
        <div class="editorial-kicker">Operations & Consistency</div>
        <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900 mt-1">系统监控与一致性中心</h1>
        <p class="text-xs sm:text-sm text-ink-500 mt-1">
          实时观测 MySQL / Redis / RabbitMQ 健康度、票务订单全周期指标、库存守恒对账与本地发件箱
        </p>
      </div>
      <button
        type="button"
        @click="refreshAll"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ivory-50 border border-ivory-300 text-xs font-medium text-ink-700 hover:border-ink-500 hover:text-ink-900 shadow-sm whitespace-nowrap shrink-0 transition"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
        刷新指标
      </button>
    </div>

    <AdminHealthCards v-if="health" :health="health" />
    <AdminKpiGrid v-if="overview" :overview="overview" />

    <!-- Unified Tabbed Audit & Outbox Panel -->
    <section id="monitor" class="xuan-card rounded-2xl overflow-hidden">
      <div class="px-5 pt-4 pb-3 border-b border-ivory-200 flex flex-wrap items-center justify-between gap-3 bg-ivory-100/50">
        <div class="inline-flex p-1 rounded-xl bg-ivory-200/80 border border-ivory-300/70 text-xs font-medium">
          <button
            type="button"
            @click="activeLogTab = 'reconcile'"
            class="px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition"
            :class="
              activeLogTab === 'reconcile'
                ? 'bg-ivory-50 text-ink-900 shadow-sm font-semibold'
                : 'text-ink-600 hover:text-ink-900'
            "
          >
            <ShieldCheck class="w-3.5 h-3.5 text-bronze-600" />
            <span>库存守恒对账日志</span>
            <span class="px-1.5 py-0.5 rounded bg-ivory-200/80 text-[10px] font-mono text-ink-600">
              {{ reconcileLogs.length }}
            </span>
            <span
              v-if="inconsistentCount > 0"
              class="px-1.5 py-0.5 rounded bg-cinnabar-600 text-[10px] font-bold text-ivory-50"
            >
              异常 {{ inconsistentCount }}
            </span>
          </button>

          <button
            type="button"
            @click="activeLogTab = 'outbox'"
            class="px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition"
            :class="
              activeLogTab === 'outbox'
                ? 'bg-ivory-50 text-ink-900 shadow-sm font-semibold'
                : 'text-ink-600 hover:text-ink-900'
            "
          >
            <MailCheck class="w-3.5 h-3.5 text-cinnabar-600" />
            <span>本地消息发件箱</span>
            <span class="px-1.5 py-0.5 rounded bg-ivory-200/80 text-[10px] font-mono text-ink-600">
              {{ outboxMessages.length }}
            </span>
            <span
              v-if="alertOutboxCount > 0"
              class="px-1.5 py-0.5 rounded bg-gilt-600 text-[10px] font-bold text-ivory-50"
            >
              待处理 {{ alertOutboxCount }}
            </span>
          </button>
        </div>

        <RouterLink
          v-if="activeLogTab === 'reconcile'"
          to="/admin/spots"
          class="text-xs text-cinnabar-600 hover:text-cinnabar-700 hover:underline font-medium"
        >
          前往景点放票触发对账 →
        </RouterLink>
      </div>

      <div class="p-5">
        <ReconcileLogTable v-if="activeLogTab === 'reconcile'" :logs="reconcileLogs" embedded />
        <OutboxMessageTable
          v-else
          :messages="outboxMessages"
          :retrying-id="retryingId"
          embedded
          @retry="handleRetry"
        />
      </div>
    </section>
  </div>
</template>
