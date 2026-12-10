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
    class="fixed top-28 xl:top-16 right-3.5 z-30 w-72 max-h-[calc(100vh-8.5rem)] xl:max-h-[65vh] overflow-y-auto bg-ink-950/92 backdrop-blur-xl border border-gilt-300/25 rounded-2xl p-3 shadow-2xl space-y-1.5"
  >
    <div class="flex items-center justify-between px-2 py-1.5 border-b border-gilt-300/15">
      <span class="font-serif text-sm font-bold text-gilt-100 tracking-wide">{{ spotName }} · 展馆导览</span>
      <button type="button" @click="emit('close-hotspot-list')" class="text-ink-400 hover:text-ivory-50 transition">
        <X class="w-4 h-4" />
      </button>
    </div>
    <button
      v-for="(h, idx) in hotspots"
      :key="h.id"
      type="button"
      @click="emit('teleport', h)"
      class="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/10 transition flex items-start justify-between gap-2 border"
      :class="
        selectedHotspot?.id === h.id
          ? 'bg-cinnabar-700/25 border-cinnabar-500/45'
          : 'border-transparent'
      "
    >
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[10px] font-mono text-gilt-300/80">0{{ idx + 1 }}</span>
          <span class="text-xs font-bold text-ivory-50 truncate">{{ h.title }}</span>
        </div>
        <div class="text-[11px] text-ivory-300/70 mt-0.5 truncate">{{ h.subtitle }}</div>
      </div>
      <Navigation class="w-3.5 h-3.5 text-gilt-300 shrink-0 mt-0.5" />
    </button>
  </div>

  <!-- Selected Hotspot Museum Exhibit Placard (Bottom-Left) -->
  <div
    v-if="selectedHotspot"
    class="fixed bottom-4 left-4 z-20 max-w-md bg-ink-950/90 backdrop-blur-xl border border-gilt-300/30 rounded-2xl p-5 shadow-2xl"
  >
    <div class="flex items-start justify-between gap-3 pb-3 border-b border-gilt-300/15">
      <div>
        <div class="text-[10px] tracking-[0.2em] uppercase text-gilt-300 font-semibold">
          {{ selectedHotspot.era }}
        </div>
        <h2 class="font-serif text-xl font-bold text-ivory-50 mt-1 tracking-wide">
          {{ selectedHotspot.title }}
        </h2>
        <div class="text-xs text-ivory-300/80 mt-0.5">{{ selectedHotspot.subtitle }}</div>
      </div>
      <button
        type="button"
        @click="emit('close-selected-hotspot')"
        class="p-1 rounded-lg hover:bg-white/10 text-ink-400 hover:text-ivory-50 transition"
      >
        <X class="w-4 h-4" />
      </button>
    </div>

    <p class="mt-3 text-xs text-ivory-200/90 leading-[1.75]">
      {{ selectedHotspot.description }}
    </p>

    <div class="mt-4 flex items-center gap-2">
      <button
        type="button"
        @click="emit('teleport', selectedHotspot)"
        class="px-4 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-ivory-50 text-xs font-semibold inline-flex items-center gap-1.5 shadow transition"
      >
        <Navigation class="w-3.5 h-3.5" />
        瞬移至此近观
      </button>
      <button
        type="button"
        @click="emit('toggle-camera-mode')"
        class="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-gilt-300/20 text-gilt-100 text-xs font-medium inline-flex items-center gap-1.5 transition"
      >
        <Eye class="w-3.5 h-3.5" />
        切换{{ cameraMode === 'first-person' ? '全景鸟瞰' : '漫步视角' }}
      </button>
    </div>
  </div>

  <!-- Compact Controls Hint (Bottom-Left) -->
  <div
    v-else-if="showHelp"
    class="fixed bottom-4 left-4 z-20 bg-ink-950/75 backdrop-blur-md border border-gilt-300/20 rounded-xl px-4 py-3 text-[11px] text-ivory-200/90 shadow-xl space-y-1 max-w-xs"
  >
    <div class="font-serif font-semibold text-gilt-200 flex items-center justify-between">
      <span>{{ cameraMode === 'first-person' ? '漫步视角操控' : '全景鸟瞰操控' }}</span>
      <button type="button" @click="emit('close-help')" class="text-ink-400 hover:text-ivory-50 ml-4">
        <X class="w-3 h-3" />
      </button>
    </div>
    <template v-if="cameraMode === 'first-person'">
      <div>
        <kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-gilt-100">W A S D</kbd>
        漫步 ·
        <kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-gilt-100">Shift</kbd> 疾步
      </div>
      <div>按住左键拖拽环视 · 点击金色浮标赏析{{ hotspotHintLabel }}</div>
      <div>按 <kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-gilt-100">V</kbd> 平滑切换全景鸟瞰视角</div>
    </template>
    <template v-else>
      <div>左键拖拽 360° 环绕 · 滚轮缩放 · 右键平移</div>
      <div>点击顶部机位胶囊可飞往经典打卡机位</div>
      <div>按 <kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-gilt-100">V</kbd> 平滑飞回漫步视角</div>
    </template>
  </div>
</template>
