<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { adminApi, getErrorMessage } from '@/api'
import { useToastStore } from '@/stores/toast'
import type { SpotDetailVO } from '@/types/spot'
import PassPoolForm from '@/components/admin/PassPoolForm.vue'
import PassPoolTable from '@/components/admin/PassPoolTable.vue'

const toast = useToastStore()
const pools = ref<SpotDetailVO[]>([])
const selectedSpotId = ref<number>(1)
const loading = ref(true)
const saving = ref(false)

async function loadPools() {
  loading.value = true
  try {
    pools.value = await adminApi.listPassPools()
    if (!pools.value.some((p) => p.id === selectedSpotId.value) && pools.value[0]) {
      selectedSpotId.value = pools.value[0].id
    }
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '加载景点票池失败'))
  } finally {
    loading.value = false
  }
}

async function handleSavePool(payload: {
  spotId: number
  totalStock: number
  price: number
  saleStartTime?: string
  saleStatus: number
}) {
  saving.value = true
  try {
    const updated = await adminApi.updatePassPool(payload.spotId, {
      totalStock: payload.totalStock,
      price: payload.price,
      saleStartTime: payload.saleStartTime,
      saleStatus: payload.saleStatus
    })
    toast.success(`「${updated.name}」数字票池已更新并同步至 Redis（当前余票 ${updated.availableStock} 张）`)
    await loadPools()
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '更新票池失败'))
  } finally {
    saving.value = false
  }
}

async function handleWarmup(spot: SpotDetailVO) {
  if (!spot.passSlotId) return
  try {
    const res = await adminApi.warmupSlot(spot.passSlotId)
    toast.success(`「${spot.name}」Redis 票池已同步（可用库存 ${res.warmedStock} 张）`)
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '同步缓存失败'))
  }
}

async function handleReconcile(spot: SpotDetailVO) {
  if (!spot.passSlotId) return
  try {
    const log = await adminApi.reconcileSlot(spot.passSlotId)
    if (log.consistent === 1) {
      toast.success(`「${spot.name}」对账通过：${log.detail}`)
    } else {
      toast.error(`「${spot.name}」对账异常：${log.detail}`)
    }
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '对账失败'))
  }
}

onMounted(loadPools)
</script>

<template>
  <div class="space-y-7 animate-fade-up">
    <div class="pb-5 border-b border-ivory-300">
      <div class="editorial-kicker">Pass Pool Curation</div>
      <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900 mt-1">3D 景点放票管理</h1>
      <p class="text-xs sm:text-sm text-ink-500 mt-1">
        为每个 3D 虚拟景点配置限量数字通票库存、售价与整点开售倒计时（保存即自动同步 Redis 票池）
      </p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <PassPoolForm
        :pools="pools"
        :selected-spot-id="selectedSpotId"
        :saving="saving"
        @select-spot="(id) => (selectedSpotId = id)"
        @save="handleSavePool"
      />
      <PassPoolTable
        :pools="pools"
        :selected-spot-id="selectedSpotId"
        :loading="loading"
        @select-spot="(id) => (selectedSpotId = id)"
        @reconcile="handleReconcile"
        @warmup="handleWarmup"
      />
    </div>
  </div>
</template>
