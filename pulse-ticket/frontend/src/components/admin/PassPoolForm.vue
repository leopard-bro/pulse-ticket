<script setup lang="ts">
import { reactive, watch } from 'vue'
import { Ticket } from 'lucide-vue-next'
import { parseServerDateTime } from '@/utils/datetime'
import type { SpotDetailVO } from '@/types/spot'

const props = defineProps<{
  pools: SpotDetailVO[]
  selectedSpotId: number
  saving: boolean
}>()

const emit = defineEmits<{
  (e: 'select-spot', spotId: number): void
  (
    e: 'save',
    payload: {
      spotId: number
      totalStock: number
      price: number
      saleStartTime?: string
      saleStatus: number
    }
  ): void
}>()

const form = reactive({
  totalStock: 200,
  price: 60,
  saleStartTime: '',
  saleStatus: 1
})

function syncFromSpot(spot: SpotDetailVO | undefined) {
  if (!spot) return
  form.totalStock = spot.totalStock ?? 200
  form.price = Number(spot.basePrice ?? 0)
  form.saleStatus = spot.saleStatus ?? 1
  const startMs = parseServerDateTime(spot.saleStartTime)
  if (spot.saleStartTime && startMs !== null && startMs > Date.now()) {
    form.saleStartTime = spot.saleStartTime.replace(' ', 'T').slice(0, 16)
  } else {
    form.saleStartTime = ''
  }
}

watch(
  () => [props.selectedSpotId, props.pools] as const,
  ([spotId, list]) => {
    const matched = list.find((s) => s.id === spotId)
    syncFromSpot(matched)
  },
  { immediate: true }
)

function handleSelectChange(event: Event) {
  const id = Number((event.target as HTMLSelectElement).value)
  emit('select-spot', id)
}

function handleSubmit() {
  const normalizedSaleStart = form.saleStartTime
    ? form.saleStartTime.length === 16
      ? `${form.saleStartTime}:00`
      : form.saleStartTime
    : undefined

  emit('save', {
    spotId: props.selectedSpotId,
    totalStock: form.totalStock,
    price: form.price,
    saleStartTime: normalizedSaleStart,
    saleStatus: form.saleStatus
  })
}
</script>

<template>
  <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
    <h2 class="text-sm font-bold text-ink-900 flex items-center gap-1.5">
      <Ticket class="w-4 h-4 text-cinnabar-600" />
      配置景点数字票池
    </h2>

    <div>
      <label class="block text-xs text-slate-500 mb-1">目标景点</label>
      <select
        :value="selectedSpotId"
        @change="handleSelectChange"
        class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
      >
        <option v-for="s in pools" :key="s.id" :value="s.id">
          #{{ s.id }} {{ s.name }}（{{ s.city }}）
        </option>
      </select>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div>
        <label class="block text-xs text-slate-500 mb-1">总放票量（张）</label>
        <input
          v-model.number="form.totalStock"
          type="number"
          min="1"
          class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </div>
      <div>
        <label class="block text-xs text-slate-500 mb-1">通票售价（¥，0 为免费）</label>
        <input
          v-model.number="form.price"
          type="number"
          min="0"
          step="0.01"
          class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </div>
    </div>

    <div>
      <label class="block text-xs text-slate-500 mb-1">整点开售时间（选填，留空则即刻开售）</label>
      <input
        v-model="form.saleStartTime"
        type="datetime-local"
        class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
      />
    </div>

    <div>
      <label class="block text-xs text-slate-500 mb-1">售票状态</label>
      <select
        v-model.number="form.saleStatus"
        class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
      >
        <option :value="1">开放抢购 / 领取</option>
        <option :value="0">暂停售票</option>
      </select>
    </div>

    <button
      type="button"
      @click="handleSubmit"
      :disabled="saving"
      class="w-full py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition"
    >
      {{ saving ? '保存并同步中...' : '保存放票配置并同步 Redis' }}
    </button>
  </div>
</template>
