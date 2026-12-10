<script setup lang="ts">
import { Server } from 'lucide-vue-next'
import type { HealthStatusVO } from '@/types/admin'

defineProps<{
  health: HealthStatusVO
}>()

const componentSubtitle: Record<string, string> = {
  mysql: '主库持久化与事务锁',
  redis: '多级缓存与 Lua 原子扣减',
  rabbitmq: '异步削峰与延时关单队列'
}
</script>

<template>
  <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
    <div
      v-for="(state, name) in health.components"
      :key="name"
      class="xuan-card rounded-2xl p-5 flex items-center justify-between gap-3"
    >
      <div class="flex items-center gap-3.5 min-w-0">
        <div
          class="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          :class="
            state === 'UP'
              ? 'bg-bronze-50 border-bronze-200 text-bronze-700'
              : 'bg-cinnabar-50 border-cinnabar-200 text-cinnabar-600'
          "
        >
          <Server class="w-4 h-4" />
        </div>
        <div class="min-w-0">
          <div class="text-xs font-mono uppercase tracking-wider font-bold text-ink-900">{{ name }}</div>
          <div class="text-[11px] text-ink-500 mt-0.5 truncate">
            {{ componentSubtitle[String(name).toLowerCase()] || '核心基础设施' }}
          </div>
        </div>
      </div>
      <span
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 border"
        :class="
          state === 'UP'
            ? 'bg-bronze-50 text-bronze-700 border-bronze-200'
            : 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-200'
        "
      >
        <span
          class="w-1.5 h-1.5 rounded-full"
          :class="state === 'UP' ? 'bg-bronze-600' : 'bg-cinnabar-600'"
        ></span>
        {{ state === 'UP' ? '运行正常' : state }}
      </span>
    </div>
  </div>
</template>
