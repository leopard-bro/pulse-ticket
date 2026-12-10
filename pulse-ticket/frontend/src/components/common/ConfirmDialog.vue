<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useConfirmStore } from '@/stores/confirm'
import { AlertTriangle, HelpCircle, X } from 'lucide-vue-next'

const confirmStore = useConfirmStore()

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && confirmStore.isOpen) {
    confirmStore.cancel()
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Transition
    enter-active-class="transition duration-150 ease-out"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="confirmStore.isOpen"
      class="fixed inset-0 z-[70] bg-ink-950/55 backdrop-blur-sm flex items-center justify-center p-4"
      @click.self="confirmStore.cancel()"
    >
      <div
        role="dialog"
        aria-modal="true"
        class="bg-ivory-50 rounded-2xl max-w-md w-full border border-ivory-300 shadow-curatorial-lg overflow-hidden"
      >
        <div class="p-6">
          <div class="flex items-start gap-3.5">
            <div
              class="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border"
              :class="
                confirmStore.options.tone === 'danger'
                  ? 'bg-cinnabar-50 border-cinnabar-200 text-cinnabar-600'
                  : confirmStore.options.tone === 'warning'
                    ? 'bg-gilt-50 border-gilt-200 text-gilt-600'
                    : 'bg-ivory-200 border-ivory-300 text-ink-800'
              "
            >
              <AlertTriangle
                v-if="confirmStore.options.tone === 'danger' || confirmStore.options.tone === 'warning'"
                class="w-5 h-5"
              />
              <HelpCircle v-else class="w-5 h-5" />
            </div>

            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <h3 class="font-serif text-lg font-bold text-ink-900">
                  {{ confirmStore.options.title }}
                </h3>
                <button
                  type="button"
                  @click="confirmStore.cancel()"
                  aria-label="关闭弹窗"
                  class="p-1 -mr-1 -mt-1 rounded-lg text-ink-400 hover:text-ink-900 hover:bg-ivory-200/70 transition"
                >
                  <X class="w-4 h-4" />
                </button>
              </div>
              <p class="mt-2 text-sm text-ink-700 leading-relaxed">
                {{ confirmStore.options.message }}
              </p>
              <div
                v-if="confirmStore.options.detail"
                class="mt-3 p-3.5 rounded-xl bg-ivory-100 border border-ivory-300/80 text-xs text-ink-600 leading-relaxed"
              >
                {{ confirmStore.options.detail }}
              </div>
            </div>
          </div>

          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              @click="confirmStore.cancel()"
              class="px-4 py-2 rounded-lg border border-ivory-300 bg-ivory-50 text-sm font-medium text-ink-600 hover:bg-ivory-200/70 hover:text-ink-900 transition"
            >
              {{ confirmStore.options.cancelText || '取消' }}
            </button>
            <button
              type="button"
              @click="confirmStore.confirm()"
              class="px-4 py-2 rounded-lg text-sm font-semibold text-ivory-50 shadow-sm transition"
              :class="
                confirmStore.options.tone === 'danger'
                  ? 'bg-cinnabar-600 hover:bg-cinnabar-700'
                  : confirmStore.options.tone === 'warning'
                    ? 'bg-gilt-600 hover:bg-gilt-500'
                    : 'bg-ink-900 hover:bg-ink-800'
              "
            >
              {{ confirmStore.options.confirmText || '确认' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
