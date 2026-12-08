<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { getOutboxStatusLabel } from '@/utils/formatters'
import type { LocalMessage } from '@/types/admin'

defineProps<{
  messages: LocalMessage[]
  retryingId: string
}>()

const emit = defineEmits<{
  (e: 'retry', msgId: string): void
}>()
</script>

<template>
  <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
    <h2 class="text-sm font-bold text-ink-900 mb-3">本地消息发件箱（t_local_message）最近 30 条</h2>

    <div v-if="messages.length === 0" class="py-8 text-center text-xs text-slate-500">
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
          <tr v-for="msg in messages" :key="msg.msgId">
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
                {{ getOutboxStatusLabel(msg.status) }}
              </span>
            </td>
            <td class="py-2.5 px-3 tabular-nums whitespace-nowrap">{{ msg.retryCount }}</td>
            <td class="py-2.5 px-3 text-slate-500 max-w-xs truncate">{{ msg.errorReason || '正常' }}</td>
            <td class="py-2.5 px-3 text-right whitespace-nowrap">
              <button
                v-if="msg.status !== 1"
                type="button"
                :disabled="retryingId === msg.msgId"
                @click="emit('retry', msg.msgId)"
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
