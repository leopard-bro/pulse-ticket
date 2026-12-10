<script setup lang="ts">
import { useToastStore } from '@/stores/toast'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-vue-next'

const toast = useToastStore()
</script>

<template>
  <div
    class="fixed top-20 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 w-[calc(100%-2rem)] max-w-md pointer-events-none"
  >
    <TransitionGroup
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 -translate-y-2 scale-95"
    >
      <div
        v-for="item in toast.items"
        :key="item.id"
        class="pointer-events-auto w-full flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm shadow-curatorial-lg border backdrop-blur-md"
        :class="{
          'bg-ivory-50/95 border-bronze-200 text-bronze-800': item.type === 'success',
          'bg-cinnabar-50/95 border-cinnabar-200 text-cinnabar-800': item.type === 'error',
          'bg-ivory-50/95 border-ivory-300 text-ink-900': item.type === 'info'
        }"
      >
        <CheckCircle2 v-if="item.type === 'success'" class="w-4 h-4 mt-0.5 shrink-0 text-bronze-600" />
        <AlertCircle v-else-if="item.type === 'error'" class="w-4 h-4 mt-0.5 shrink-0 text-cinnabar-600" />
        <Info v-else class="w-4 h-4 mt-0.5 shrink-0 text-gilt-600" />
        <span class="leading-relaxed flex-1 min-w-0 break-words">{{ item.message }}</span>
        <button
          type="button"
          @click="toast.dismiss(item.id)"
          aria-label="关闭提示"
          class="p-0.5 -mr-1 rounded-md opacity-60 hover:opacity-100 transition shrink-0"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
