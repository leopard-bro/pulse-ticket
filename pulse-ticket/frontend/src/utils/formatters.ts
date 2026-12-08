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
  if (order.timeSlot === 0) return '3D 虚拟参观通票（不限时段）'
  if (order.playDate) return `${order.playDate} ${order.timeSlotLabel}`
  return order.timeSlotLabel || '3D 虚拟参观通票'
}

export function getOrderStatusBadgeClass(status: number): string {
  switch (status) {
    case 0:
      return 'bg-amber-100 text-amber-800'
    case 1:
      return 'bg-emerald-100 text-emerald-800'
    case 4:
      return 'bg-sky-100 text-sky-800'
    case 3:
      return 'bg-slate-200 text-slate-700'
    default:
      return 'bg-slate-100 text-slate-500'
  }
}

export function getOrderStatusLabel(order: Pick<OrderVO, 'status' | 'statusLabel'>): string {
  if (order.status === 1) return '已生效'
  return order.statusLabel
}

export function getOutboxStatusLabel(status: number): string {
  if (status === 0) return '待确认/待重试'
  if (status === 1) return 'Broker 已确认'
  return '失败待人工介入'
}
