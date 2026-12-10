<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { getOutboxStatusLabel } from '@/utils/formatters'
import type { LocalMessage } from '@/types/admin'

defineProps<{
  messages: LocalMessage[]
  retryingId: string
  embedded?: boolean
}>()

const emit = defineEmits<{
  (e: 'retry', msgId: string): void
}>()
</script>

<template>
  <div :class="embedded ? '' : 'xuan-card rounded-2xl p-6'">
    <h2 v-if="!embedded" class="font-serif text-base font-bold text-ink-900 mb-4">
      本地消息发件箱（t_local_message）最近 30 条
    </h2>

    <div v-if="messages.length === 0" class="py-10 text-center text-xs text-ink-500 bg-ivory-100/60 rounded-xl border border-dashed border-ivory-300">
      当前暂无本地消息记录。
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[720px] text-left text-xs">
        <thead class="bg-ivory-100 text-ink-500 border-y border-ivory-300/80">
          <tr>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">消息 ID</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">业务类型 / 路由</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">投递状态</th>
            <th class="py-2.5 px-3 whitespace-nowrap font-medium">重试次数</th>
            <th class="py-2.5 px-3 font-medium">说明 / 失败原因</th>
            <th class="py-2.5 px-3 text-right whitespace-nowrap font-medium">操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-ivory-200">
          <tr v-for="msg in messages" :key="msg.msgId" class="hover:bg-ivory-100/60 transition">
            <td class="py-3 px-3 font-mono font-medium text-ink-900 whitespace-nowrap">{{ msg.msgId }}</td>
            <td class="py-3 px-3">
              <div class="font-medium text-ink-800 whitespace-nowrap">{{ msg.bizType }}</div>
              <div class="text-ink-400 whitespace-nowrap font-mono text-[11px]">{{ msg.exchangeName }} → {{ msg.routingKey }}</div>
            </td>
            <td class="py-3 px-3 whitespace-nowrap">
              <span
                class="inline-block px-2.5 py-0.5 rounded-md font-semibold whitespace-nowrap border"
                :class="
                  msg.status === 1
                    ? 'bg-bronze-50 text-bronze-700 border-bronze-200'
                    : msg.status === 0
                      ? 'bg-gilt-50 text-gilt-600 border-gilt-200'
                      : 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-200'
                "
              >
                {{ getOutboxStatusLabel(msg.status) }}
              </span>
            </td>
            <td class="py-3 px-3 tabular-nums whitespace-nowrap text-ink-700">{{ msg.retryCount }}</td>
            <td class="py-3 px-3 text-ink-500 max-w-xs truncate">{{ msg.errorReason || '正常' }}</td>
            <td class="py-3 px-3 text-right whitespace-nowrap">
              <button
                v-if="msg.status !== 1"
                type="button"
                :disabled="retryingId === msg.msgId"
                @click="emit('retry', msg.msgId)"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-ink-900 text-ivory-50 hover:bg-cinnabar-600 font-medium whitespace-nowrap transition"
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
