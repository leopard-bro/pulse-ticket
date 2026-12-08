<script setup lang="ts">
import { Server } from 'lucide-vue-next'
import type { HealthStatusVO } from '@/types/admin'

defineProps<{
  health: HealthStatusVO
}>()
</script>

<template>
  <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
</template>
