import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface ConfirmOptions {
  title: string
  message: string
  detail?: string
  confirmText?: string
  cancelText?: string
  tone?: 'danger' | 'warning' | 'default'
}

export const useConfirmStore = defineStore('confirm', () => {
  const isOpen = ref(false)
  const options = ref<ConfirmOptions>({
    title: '确认操作',
    message: '',
    confirmText: '确认',
    cancelText: '取消',
    tone: 'default'
  })

  let resolver: ((accepted: boolean) => void) | null = null

  function open(opts: ConfirmOptions): Promise<boolean> {
    if (resolver) {
      resolver(false)
      resolver = null
    }
    options.value = {
      confirmText: '确认',
      cancelText: '取消',
      tone: 'default',
      ...opts
    }
    isOpen.value = true
    return new Promise<boolean>((resolve) => {
      resolver = resolve
    })
  }

  function respond(accepted: boolean) {
    isOpen.value = false
    const resolve = resolver
    resolver = null
    resolve?.(accepted)
  }

  return {
    isOpen,
    options,
    open,
    confirm: () => respond(true),
    cancel: () => respond(false)
  }
})
