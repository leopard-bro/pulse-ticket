import http, { unwrap } from './http'
import type {
  DashboardOverviewVO,
  HealthStatusVO,
  LocalMessage,
  StockReconcileLog
} from '@/types/admin'
import type { SpotDetailVO } from '@/types/spot'

export const adminApi = {
  health: () => unwrap<HealthStatusVO>(http.get('/health')),
  overview: () => unwrap<DashboardOverviewVO>(http.get('/admin/dashboard/overview')),
  listPassPools: () => unwrap<SpotDetailVO[]>(http.get('/admin/pass-pools')),
  updatePassPool: (
    spotId: number,
    payload: { totalStock: number; price: number; saleStartTime?: string; saleStatus?: number }
  ) => unwrap<SpotDetailVO>(http.put(`/admin/spots/${spotId}/pass-pool`, payload)),
  warmupSlot: (slotId: number) =>
    unwrap<{ slotId: number; warmedStock: number }>(http.post(`/admin/slots/${slotId}/warmup`)),
  reconcileSlot: (slotId: number) =>
    unwrap<StockReconcileLog>(http.post(`/admin/reconcile/slots/${slotId}`)),
  reconcileLogs: (slotId?: number) =>
    unwrap<StockReconcileLog[]>(
      http.get('/admin/reconcile/logs', { params: slotId ? { slotId } : {} })
    ),
  outboxMessages: (status?: number) =>
    unwrap<LocalMessage[]>(
      http.get('/admin/outbox/messages', { params: status !== undefined ? { status } : {} })
    ),
  retryOutbox: (msgId: string) =>
    unwrap<{ msgId: string; dispatched: boolean }>(
      http.post(`/admin/outbox/messages/${encodeURIComponent(msgId)}/retry`)
    )
}
