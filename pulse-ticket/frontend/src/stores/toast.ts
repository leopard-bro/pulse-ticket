import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface ToastItem {
  id: number
  type: 'success' | 'error' | 'info'
  message: string
}

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastItem[]>([])
  let nextId = 1

  function push(message: string, type: ToastItem['type'] = 'info', duration = 3500) {
    const id = nextId++
    items.value.push({ id, type, message })
    window.setTimeout(() => {
      items.value = items.value.filter((t) => t.id !== id)
    }, duration)
  }

  return {
    items,
    success: (msg: string) => push(msg, 'success'),
    error: (msg: string) => push(msg, 'error', 4500),
    info: (msg: string) => push(msg, 'info')
  }
})
