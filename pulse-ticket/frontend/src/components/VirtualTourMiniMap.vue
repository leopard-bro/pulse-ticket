<script setup lang="ts">
import { computed } from 'vue'
import type { VirtualTourHotspotVO } from '@/types/api'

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

const isSanxingdui = computed(() => props.sceneCode.toUpperCase() === 'SANXINGDUI_MUSEUM')

const mapTitle = computed(() => (isSanxingdui.value ? '三星堆馆区导览图' : '紫禁城中轴导览图'))

// Palace Museum: X in [-84, 84], Z in [-126, 102] -> 168 x 228
// Sanxingdui:    X in [-64, 64], Z in [-86, 78]   -> 168 x 216 (scaled nicely to 168 x 228)
const toSvgX = (wx: number) => {
  if (isSanxingdui.value) {
    return 84 + wx * 1.2
  }
  return 84 + wx
}

const toSvgY = (wz: number) => {
  if (isSanxingdui.value) {
    return 118 + wz * 1.25
  }
  return 126 + wz
}

const playerSvgX = computed(() => Math.max(8, Math.min(160, toSvgX(props.playerX))))
const playerSvgY = computed(() => Math.max(8, Math.min(220, toSvgY(props.playerZ))))
const coneRotationDeg = computed(() => (-props.playerYaw * 180) / Math.PI)
</script>

<template>
  <div class="bg-ink-900/80 backdrop-blur-md border border-amber-200/25 rounded-2xl p-3 shadow-2xl text-white w-44 select-none">
    <div class="flex items-center justify-between text-[11px] text-amber-200/90 font-medium mb-1.5 px-0.5">
      <span>{{ mapTitle }}</span>
      <span class="text-[10px] text-slate-300">北 ↑</span>
    </div>

    <svg viewBox="0 0 168 228" class="w-full h-auto rounded-xl bg-[#161e2e] border border-white/10">
      <!-- Sanxingdui Museum Top-Down Map -->
      <template v-if="isSanxingdui">
        <!-- Park boundary -->
        <rect x="6" y="4" width="156" height="220" rx="6" fill="#1d2a2a" stroke="#3f7a6d" stroke-width="2" />

        <!-- Northern Sacrificial Pits Archaeological Zone -->
        <rect x="44" y="16" width="80" height="34" rx="4" fill="#6b5138" opacity="0.72" stroke="#d4a64a" stroke-width="1" />
        <rect x="54" y="22" width="24" height="22" rx="1.5" fill="#4f3a27" />
        <rect x="90" y="22" width="24" height="22" rx="1.5" fill="#4f3a27" />

        <!-- Observation Catwalk -->
        <rect x="74" y="50" width="20" height="16" fill="#9c734b" opacity="0.9" />

        <!-- Main Museum Hall ("堆列三星") -->
        <rect x="34" y="66" width="100" height="98" rx="4" fill="#232b36" stroke="#b8a68d" stroke-width="2" />

        <!-- North Gold Mask & Scepter Treasure Dais -->
        <rect x="64" y="70" width="40" height="18" rx="2" fill="#d4a64a" opacity="0.4" stroke="#f5c954" stroke-width="1" />

        <!-- West & East Relic Galleries -->
        <rect x="42" y="96" width="24" height="24" rx="3" fill="#2e5d54" opacity="0.85" />
        <rect x="102" y="96" width="24" height="24" rx="3" fill="#2e5d54" opacity="0.85" />

        <!-- Central Sacred Bronze Tree Circular Atrium -->
        <circle cx="84" cy="118" r="13" fill="#1b3a36" stroke="#f5c954" stroke-width="1.5" />

        <!-- Slanted South "古蜀之眼" Entrance Canopy -->
        <rect x="28" y="156" width="44" height="12" rx="2" fill="#3f7368" />
        <rect x="96" y="156" width="44" height="12" rx="2" fill="#3f7368" />
        <rect x="68" y="158" width="32" height="10" rx="2" fill="#e6b84c" opacity="0.85" />

        <!-- Twin Entrance Reflecting Pools -->
        <rect x="16" y="176" width="44" height="24" rx="2" fill="#225d62" opacity="0.82" />
        <rect x="108" y="176" width="44" height="24" rx="2" fill="#225d62" opacity="0.82" />
        <!-- Central Ceremonial Approach -->
        <rect x="76" y="168" width="16" height="44" fill="#c2b9a9" opacity="0.35" />
      </template>

      <!-- Forbidden City Central Axis Top-Down Map -->
      <template v-else>
        <!-- Outer crimson palace walls -->
        <rect x="6" y="4" width="156" height="220" rx="4" fill="#232c3d" stroke="#b93a32" stroke-width="2.5" />

        <!-- Central Imperial Axis Road -->
        <rect x="80" y="14" width="8" height="202" fill="#d8cfc0" opacity="0.25" />

        <!-- Three-tier I-shaped Marble Terrace -->
        <rect x="55" y="18" width="58" height="24" rx="2" fill="#e8dfd0" opacity="0.22" />
        <rect x="66" y="42" width="36" height="26" rx="1" fill="#e8dfd0" opacity="0.22" />
        <rect x="52" y="68" width="64" height="28" rx="2" fill="#e8dfd0" opacity="0.24" />

        <!-- 保和殿 -->
        <rect x="67" y="21" width="34" height="14" rx="1.5" fill="#d99e26" opacity="0.88" />
        <!-- 中和殿 -->
        <rect x="76" y="45" width="16" height="14" rx="1.5" fill="#e6b84c" opacity="0.92" />
        <!-- 太和殿 -->
        <rect x="62" y="71" width="44" height="19" rx="2" fill="#f3c64f" />

        <!-- East & West Galleries -->
        <rect x="20" y="62" width="9" height="84" rx="1.5" fill="#c9443b" opacity="0.7" />
        <rect x="139" y="62" width="9" height="84" rx="1.5" fill="#c9443b" opacity="0.7" />

        <!-- 太和门 -->
        <rect x="65" y="141" width="38" height="13" rx="1.5" fill="#d99e26" opacity="0.85" />

        <!-- 内金水河 -->
        <rect x="10" y="166" width="148" height="8" fill="#2d7a7e" opacity="0.78" />
        <rect x="81" y="165" width="6" height="10" fill="#f4eee2" opacity="0.9" />

        <!-- 午门 U-shape -->
        <rect x="48" y="192" width="72" height="12" rx="1.5" fill="#b93a32" />
        <rect x="48" y="192" width="10" height="28" rx="1.5" fill="#b93a32" />
        <rect x="110" y="192" width="10" height="28" rx="1.5" fill="#b93a32" />
      </template>

      <!-- Clickable Landmark Teleport Dots -->
      <g
        v-for="h in hotspots"
        :key="h.id"
        class="cursor-pointer group"
        @click="emit('select-hotspot', h)"
      >
        <circle
          :cx="toSvgX(h.markerX)"
          :cy="toSvgY(h.markerZ)"
          :r="activeHotspotId === h.id ? 6.2 : 4.6"
          :fill="activeHotspotId === h.id ? '#fde047' : isSanxingdui ? '#5eead4' : '#f59e0b'"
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
