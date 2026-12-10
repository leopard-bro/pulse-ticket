import type { OrderVO } from '@/types/order'

export function isFreeAmount(amount: number | string | null | undefined): boolean {
  return Number(amount ?? 0) === 0
}

export function formatPrice(amount: number | string | null | undefined, freeLabel = '免费'): string {
  if (isFreeAmount(amount)) return freeLabel
  return `¥${Number(amount ?? 0).toFixed(2)}`
}

export function formatPassType(
  order: Pick<OrderVO, 'timeSlot' | 'playDate' | 'timeSlotLabel'>
): string {
  if (order.timeSlot === 0) return '3D 虚拟参观数字通票 · 不限时段'
  if (order.playDate) return `${order.playDate} ${order.timeSlotLabel}`
  return order.timeSlotLabel || '3D 虚拟参观数字通票'
}

export function getOrderStatusBadgeClass(status: number): string {
  switch (status) {
    case 0:
      return 'bg-gilt-100 text-gilt-600 border border-gilt-200'
    case 1:
      return 'bg-bronze-50 text-bronze-700 border border-bronze-200'
    case 4:
      return 'bg-ivory-200 text-ink-800 border border-ivory-300'
    case 3:
      return 'bg-ivory-200/70 text-ink-500 border border-ivory-300'
    default:
      return 'bg-ivory-200/60 text-ink-400 border border-ivory-300'
  }
}

export function getOrderStatusLabel(order: Pick<OrderVO, 'status' | 'statusLabel'>): string {
  if (order.status === 1) return '已生效'
  return order.statusLabel
}

export function getOutboxStatusLabel(status: number): string {
  if (status === 0) return '待确认 / 待重试'
  if (status === 1) return '已投递确认'
  return '异常待人工介入'
}
