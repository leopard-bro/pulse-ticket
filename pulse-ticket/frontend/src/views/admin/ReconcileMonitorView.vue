<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { adminApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { LocalMessage, StockReconcileLog } from '@/types/api'
import { RefreshCw, ShieldCheck, RotateCcw } from 'lucide-vue-next'

const toast = useToastStore()
const reconcileLogs = ref<StockReconcileLog[]>([])
const outboxMessages = ref<LocalMessage[]>([])
const loading = ref(true)
const retryingId = ref('')

async function loadAll() {
  loading.value = true
  try {
    const [logs, msgs] = await Promise.all([
      adminApi.reconcileLogs(),
      adminApi.outboxMessages()
    ])
    reconcileLogs.value = logs
    outboxMessages.value = msgs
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
    await loadAll()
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

onMounted(loadAll)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900">库存双向对账与 Outbox 消息中心</h1>
        <p class="text-xs text-slate-500 mt-1">实时审计 Redis ↔ MySQL 库存守恒记录，排查并一键重投本地消息表（t_local_message）</p>
      </div>
      <button
        @click="loadAll"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
        刷新列表
      </button>
    </div>

    <!-- Reconcile Logs Table -->
    <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
      <h2 class="text-sm font-bold text-ink-900 mb-3 flex items-center gap-1.5">
        <ShieldCheck class="w-4 h-4 text-emerald-600" />
        Redis ↔ MySQL 库存守恒对账日志（最近 20 条）
      </h2>

      <div v-if="reconcileLogs.length === 0" class="py-8 text-center text-xs text-slate-500">
        暂无对账记录，可在「景区放票与 Redis 预热」页面点击任意场次的【对账】触发核验。
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th class="py-2.5 px-3">场次 ID</th>
              <th class="py-2.5 px-3">总票 / DB余票 / Redis余票 / 有效单</th>
              <th class="py-2.5 px-3">结果</th>
              <th class="py-2.5 px-3">结论明细</th>
              <th class="py-2.5 px-3">操作人 / 时间</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="log in reconcileLogs" :key="log.id">
              <td class="py-2.5 px-3 font-mono">#{{ log.slotId }}</td>
              <td class="py-2.5 px-3 tabular-nums">
                {{ log.totalStock }} / <strong>{{ log.mysqlAvailable }}</strong> /
                {{ log.redisAvailable ?? '未预热' }} / {{ log.activeOrderCount }}
              </td>
              <td class="py-2.5 px-3">
                <span
                  class="px-2 py-0.5 rounded-full font-semibold"
                  :class="log.consistent === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'"
                >
                  {{ log.consistent === 1 ? '一致' : '异常' }}
                </span>
              </td>
              <td class="py-2.5 px-3 text-slate-600">{{ log.detail }}</td>
              <td class="py-2.5 px-3 text-slate-500 tabular-nums">{{ log.operator }} · {{ log.createdAt }}</td>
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
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th class="py-2.5 px-3">消息 ID</th>
              <th class="py-2.5 px-3">业务类型 / 路由</th>
              <th class="py-2.5 px-3">状态</th>
              <th class="py-2.5 px-3">重试次数</th>
              <th class="py-2.5 px-3">说明 / 失败原因</th>
              <th class="py-2.5 px-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="msg in outboxMessages" :key="msg.msgId">
              <td class="py-2.5 px-3 font-mono font-medium text-ink-900">{{ msg.msgId }}</td>
              <td class="py-2.5 px-3">
                <div class="font-medium">{{ msg.bizType }}</div>
                <div class="text-slate-400">{{ msg.exchangeName }} → {{ msg.routingKey }}</div>
              </td>
              <td class="py-2.5 px-3">
                <span
                  class="px-2 py-0.5 rounded-full font-semibold"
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
              <td class="py-2.5 px-3 tabular-nums">{{ msg.retryCount }}</td>
              <td class="py-2.5 px-3 text-slate-500 max-w-xs truncate">{{ msg.errorReason || '正常' }}</td>
              <td class="py-2.5 px-3 text-right">
                <button
                  v-if="msg.status !== 1"
                  :disabled="retryingId === msg.msgId"
                  @click="handleRetry(msg.msgId)"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-ink-900 text-white hover:bg-ink-800 font-medium"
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
  </div>
</template>
