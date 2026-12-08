import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface ToastItem {
  id: number
  type: 'success' | 'error' | 'info'
  message: string
}

const MAX_TOASTS = 3

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastItem[]>([])
  const timers = new Map<number, number>()
  let nextId = 1

  function dismiss(id: number) {
    const timer = timers.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.delete(id)
    }
    items.value = items.value.filter((t) => t.id !== id)
  }

  function push(message: string, type: ToastItem['type'] = 'info', duration = 3500) {
    const id = nextId++
    while (items.value.length >= MAX_TOASTS) {
      const oldest = items.value[0]
      if (oldest) dismiss(oldest.id)
      else break
    }
    items.value.push({ id, type, message })
    const timer = window.setTimeout(() => dismiss(id), duration)
    timers.set(id, timer)
  }

  return {
    items,
    dismiss,
    success: (msg: string) => push(msg, 'success'),
    error: (msg: string) => push(msg, 'error', 4500),
    info: (msg: string) => push(msg, 'info')
  }
})
