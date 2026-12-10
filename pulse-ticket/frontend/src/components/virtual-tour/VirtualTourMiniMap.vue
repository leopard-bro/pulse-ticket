<script setup lang="ts">
import { computed, type Component } from 'vue'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'
import PalaceMiniMapLayer from './minimap/PalaceMiniMapLayer.vue'
import NationalMiniMapLayer from './minimap/NationalMiniMapLayer.vue'
import SanxingduiMiniMapLayer from './minimap/SanxingduiMiniMapLayer.vue'

interface MiniMapProfile {
  title: string
  layer: Component
  dotColor: string
  toSvgX: (wx: number) => number
  toSvgY: (wz: number) => number
}

const MINIMAP_PROFILES: Record<string, MiniMapProfile> = {
  PALACE_MUSEUM: {
    title: '紫禁城中轴导览图',
    layer: PalaceMiniMapLayer,
    dotColor: '#f59e0b',
    toSvgX: (wx) => 84 + wx,
    toSvgY: (wz) => 126 + wz
  },
  NATIONAL_MUSEUM: {
    title: '国博殿堂导览图',
    layer: NationalMiniMapLayer,
    dotColor: '#f6c95b',
    toSvgX: (wx) => 84 + wx * 1.25,
    toSvgY: (wz) => 106 + wz * 1.45
  },
  SANXINGDUI_MUSEUM: {
    title: '三星堆馆区导览图',
    layer: SanxingduiMiniMapLayer,
    dotColor: '#5eead4',
    toSvgX: (wx) => 84 + wx * 1.2,
    toSvgY: (wz) => 118 + wz * 1.25
  }
}

const props = defineProps<{
  sceneCode: string
  playerX: number
  playerZ: number
  playerYaw: number
  hotspots: VirtualTourHotspotVO[]
  activeHotspotId?: string | null
}>()

const emit = defineEmits<{
  (e: 'select-hotspot', hotspot: VirtualTourHotspotVO): void
}>()

const profile = computed(
  () => MINIMAP_PROFILES[props.sceneCode.toUpperCase()] ?? MINIMAP_PROFILES.PALACE_MUSEUM
)

const playerSvgX = computed(() => Math.max(8, Math.min(160, profile.value.toSvgX(props.playerX))))
const playerSvgY = computed(() => Math.max(8, Math.min(220, profile.value.toSvgY(props.playerZ))))
const coneRotationDeg = computed(() => (-props.playerYaw * 180) / Math.PI)
</script>

<template>
  <div class="bg-[#161310]/88 backdrop-blur-md border border-amber-300/30 rounded-2xl p-3 shadow-2xl text-amber-50 w-44 select-none">
    <div class="flex items-center justify-between text-[11px] text-amber-200 font-serif font-semibold mb-1.5 px-0.5">
      <span>{{ profile.title }}</span>
      <span class="text-[10px] font-sans text-amber-100/80">北 ↑</span>
    </div>

    <svg viewBox="0 0 168 228" class="w-full h-auto rounded-xl bg-[#181512] border border-gilt-300/15">
      <component :is="profile.layer" />

      <!-- Clickable Landmark Teleport Dots -->
      <g
        v-for="h in hotspots"
        :key="h.id"
        class="cursor-pointer group"
        @click="emit('select-hotspot', h)"
      >
        <circle
          :cx="profile.toSvgX(h.markerX)"
          :cy="profile.toSvgY(h.markerZ)"
          :r="activeHotspotId === h.id ? 6.2 : 4.6"
          :fill="activeHotspotId === h.id ? '#fde047' : profile.dotColor"
          stroke="#111827"
          stroke-width="1.2"
        />
        <title>{{ h.title }}（点击查看并传送）</title>
      </g>

      <!-- Live Player Position + FOV Direction Cone -->
      <g :transform="`translate(${playerSvgX}, ${playerSvgY})`">
        <g :transform="`rotate(${coneRotationDeg})`">
          <path d="M 0 0 L -11 -22 A 24 24 0 0 1 11 -22 Z" fill="rgba(56, 189, 248, 0.36)" />
        </g>
        <circle r="4.2" fill="#38bdf8" stroke="#ffffff" stroke-width="1.5" />
      </g>
    </svg>

    <div class="mt-1.5 text-[10px] text-slate-300/85 text-center">点击导览圆点可查看并瞬移</div>
  </div>
</template>
