<script setup lang="ts">
import { Eye, Navigation, X } from 'lucide-vue-next'
import type { CameraMode } from '@/three/types'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'

defineProps<{
  spotName: string
  hotspots: VirtualTourHotspotVO[]
  selectedHotspot: VirtualTourHotspotVO | null
  showHotspotList: boolean
  showHelp: boolean
  cameraMode: CameraMode
  hotspotHintLabel: string
}>()

const emit = defineEmits<{
  (e: 'close-hotspot-list'): void
  (e: 'close-selected-hotspot'): void
  (e: 'close-help'): void
  (e: 'teleport', hotspot: VirtualTourHotspotVO): void
  (e: 'toggle-camera-mode'): void
}>()
</script>

<template>
  <!-- Landmarks Quick-Jump Popover -->
  <div
    v-if="showHotspotList"
    class="fixed top-28 xl:top-16 right-3 sm:right-4 z-30 w-72 max-h-[calc(100vh-8.5rem)] xl:max-h-[65vh] overflow-y-auto bg-slate-950/95 backdrop-blur-xl border border-amber-200/30 rounded-2xl p-3 shadow-2xl space-y-1.5"
  >
    <div class="flex items-center justify-between px-2 py-1 border-b border-white/10">
      <span class="font-serif text-sm font-bold text-amber-100">{{ spotName }} · 导览地标</span>
      <button type="button" @click="emit('close-hotspot-list')" class="text-slate-400 hover:text-white">
        <X class="w-4 h-4" />
      </button>
    </div>
    <button
      v-for="h in hotspots"
      :key="h.id"
      type="button"
      @click="emit('teleport', h)"
      class="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/10 transition flex items-start justify-between gap-2"
      :class="selectedHotspot?.id === h.id ? 'bg-cinnabar-600/30 border border-cinnabar-500/40' : ''"
    >
      <div>
        <div class="text-xs font-bold text-amber-100">{{ h.title }}</div>
        <div class="text-[11px] text-slate-300 mt-0.5">{{ h.subtitle }}</div>
      </div>
      <Navigation class="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
    </button>
  </div>

  <!-- Selected Hotspot Cultural Guide Card (Bottom-Left) -->
  <div
    v-if="selectedHotspot"
    class="fixed bottom-4 left-4 z-20 max-w-md bg-ink-900/90 backdrop-blur-xl border border-amber-200/35 rounded-2xl p-5 shadow-2xl"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <div class="text-[11px] text-amber-300 font-medium">{{ selectedHotspot.era }}</div>
        <h2 class="font-serif text-lg font-bold text-amber-50 mt-0.5">{{ selectedHotspot.title }}</h2>
        <div class="text-xs text-slate-300">{{ selectedHotspot.subtitle }}</div>
      </div>
      <button
        type="button"
        @click="emit('close-selected-hotspot')"
        class="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
      >
        <X class="w-4 h-4" />
      </button>
    </div>

    <p class="mt-3 text-xs text-slate-200/95 leading-relaxed">
      {{ selectedHotspot.description }}
    </p>

    <div class="mt-4 flex items-center gap-2">
      <button
        type="button"
        @click="emit('teleport', selectedHotspot)"
        class="px-3.5 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow"
      >
        <Navigation class="w-3.5 h-3.5" />
        瞬移至此近观
      </button>
      <button
        type="button"
        @click="emit('toggle-camera-mode')"
        class="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 text-xs font-medium inline-flex items-center gap-1.5"
      >
        <Eye class="w-3.5 h-3.5" />
        切换{{ cameraMode === 'first-person' ? '全景鸟瞰' : '第一人称' }}
      </button>
    </div>
  </div>

  <!-- Compact Controls Hint (Bottom-Left when no hotspot card open) -->
  <div
    v-else-if="showHelp"
    class="fixed bottom-4 left-4 z-20 bg-ink-900/75 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 text-[11px] text-slate-200 shadow-xl space-y-1 max-w-xs"
  >
    <div class="font-semibold text-amber-200 flex items-center justify-between">
      <span>{{ cameraMode === 'first-person' ? '第一人称漫游操控' : '全景鸟瞰操控' }}</span>
      <button type="button" @click="emit('close-help')" class="text-slate-400 hover:text-white ml-4">
        <X class="w-3 h-3" />
      </button>
    </div>
    <template v-if="cameraMode === 'first-person'">
      <div>
        <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">W A S D</kbd> / 方向键漫步 ·
        <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">Shift</kbd> 疾步
      </div>
      <div>按住左键拖拽环视 · 点击金色浮标查看{{ hotspotHintLabel }}</div>
      <div>按 <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">V</kbd> 平滑切换全景鸟瞰视角</div>
    </template>
    <template v-else>
      <div>左键拖拽 360° 环绕 · 滚轮缩放 · 右键平移</div>
      <div>点击顶部机位胶囊可飞往经典打卡机位</div>
      <div>按 <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">V</kbd> 平滑飞回第一人称站立点</div>
    </template>
  </div>
</template>
