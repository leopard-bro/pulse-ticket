<script setup lang="ts">
import { useToastStore } from '@/stores/toast'
import { CheckCircle2, AlertCircle, Info } from 'lucide-vue-next'

const toast = useToastStore()
</script>

<template>
  <div class="fixed top-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none">
    <TransitionGroup
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-for="item in toast.items"
        :key="item.id"
        class="pointer-events-auto flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm shadow-lg border backdrop-blur-md"
        :class="{
          'bg-emerald-50/95 border-emerald-200 text-emerald-900': item.type === 'success',
          'bg-red-50/95 border-red-200 text-red-900': item.type === 'error',
          'bg-white/95 border-ivory-300 text-ink-800': item.type === 'info'
        }"
      >
        <CheckCircle2 v-if="item.type === 'success'" class="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
        <AlertCircle v-else-if="item.type === 'error'" class="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
        <Info v-else class="w-4 h-4 mt-0.5 shrink-0 text-cinnabar-600" />
        <span class="leading-relaxed">{{ item.message }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>
