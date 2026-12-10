<script setup lang="ts">
import {
  ArrowLeft,
  Box,
  Compass,
  Crosshair,
  Footprints,
  Globe,
  HelpCircle,
  MapPin,
  Sparkles,
  Sun,
  Sunrise,
  Sunset
} from 'lucide-vue-next'
import type {
  BakedLightmapState,
  CameraMode,
  CameraPreset,
  LightingPreset,
  RenderQuality
} from '@/three/types'
import type { VirtualTourAccessVO } from '@/types/virtualTour'

defineProps<{
  accessInfo: VirtualTourAccessVO
  exitLabel: string
  currentZone: string
  cameraMode: CameraMode
  lightingPreset: LightingPreset
  pointerLocked: boolean
  presets: CameraPreset[]
  activePresetId: string
  showHotspotList: boolean
  showModelWorkshop: boolean
  showHelp: boolean
  isDevMode: boolean
  renderQuality: RenderQuality
  hasModelSlots: boolean
  activeGlbCount: number
  bakedLightmapState: BakedLightmapState | null
}>()

const emit = defineEmits<{
  (e: 'exit'): void
  (e: 'switch-camera-mode', mode: CameraMode): void
  (e: 'select-preset', preset: CameraPreset): void
  (e: 'engage-pointer-lock'): void
  (e: 'select-lighting', preset: LightingPreset): void
  (e: 'toggle-render-quality'): void
  (e: 'toggle-model-workshop'): void
  (e: 'toggle-hotspot-list'): void
  (e: 'toggle-help'): void
  (e: 'toggle-baked', enabled: boolean): void
}>()
</script>

<template>
  <div class="fixed top-3.5 inset-x-3.5 z-20 flex items-start justify-between gap-2 pointer-events-none">
    <!-- Top-Left: Compact Single-Row Exit + Venue Title & Live Zone -->
    <div class="flex items-center gap-1.5 min-w-0 max-w-[44vw] lg:max-w-[360px] pointer-events-auto">
      <button
        type="button"
        @click="emit('exit')"
        :title="exitLabel"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ink-950/90 hover:bg-ink-950 backdrop-blur-md border border-gilt-300/30 text-xs font-medium text-ivory-50 shadow-lg transition whitespace-nowrap shrink-0"
      >
        <ArrowLeft class="w-3.5 h-3.5 text-gilt-300" />
        <span class="hidden sm:inline">{{ exitLabel }}</span>
      </button>

      <div
        class="px-3 py-2 rounded-xl bg-ink-950/90 backdrop-blur-md border border-gilt-300/30 shadow-lg min-w-0 flex items-center gap-2"
        :title="`${accessInfo.sceneTitle} · ${currentZone}`"
      >
        <span class="font-serif text-xs font-bold text-gilt-100 leading-tight truncate tracking-wide">
          {{ accessInfo.spotName }}
        </span>
        <span class="hidden md:inline-block h-3 w-px bg-gilt-300/25 shrink-0"></span>
        <span class="hidden md:inline-flex items-center gap-1 text-[11px] text-ivory-200/85 truncate">
          <MapPin class="w-3 h-3 text-cinnabar-500 shrink-0" />
          {{ currentZone }}
        </span>
      </div>

      <button
        v-if="isDevMode && bakedLightmapState?.ready"
        type="button"
        @click="emit('toggle-baked', !bakedLightmapState.enabled)"
        class="hidden lg:inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border backdrop-blur-md shadow text-[11px] whitespace-nowrap transition shrink-0"
        :class="
          bakedLightmapState.enabled
            ? 'bg-gilt-600/30 border-gilt-300/45 text-gilt-100'
            : 'bg-ink-950/80 border-white/15 text-ivory-300 hover:text-white'
        "
        title="切换 Cycles GI 烘焙与实时光影"
      >
        <Sparkles class="w-3 h-3 text-gilt-300 shrink-0" />
        {{ bakedLightmapState.enabled ? 'Cycles GI' : '实时模式' }}
      </button>
    </div>

    <!-- Top-Center: Mode Switcher + Contextual Presets -->
    <div class="flex flex-col items-center gap-1.5 pointer-events-auto shrink-0">
      <div class="flex items-center p-1 rounded-xl bg-ink-950/85 backdrop-blur-md border border-gilt-300/25 shadow-2xl whitespace-nowrap">
        <button
          type="button"
          @click="emit('switch-camera-mode', 'first-person')"
          class="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition"
          :class="cameraMode === 'first-person' ? 'bg-cinnabar-600 text-ivory-50 shadow' : 'text-ivory-200/80 hover:text-white'"
        >
          <Footprints class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">漫步视角</span>
        </button>
        <button
          type="button"
          @click="emit('switch-camera-mode', 'panoramic')"
          class="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition"
          :class="cameraMode === 'panoramic' ? 'bg-gilt-300 text-ink-950 shadow' : 'text-ivory-200/80 hover:text-white'"
        >
          <Globe class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">全景鸟瞰</span>
        </button>
        <button
          v-if="cameraMode === 'first-person' && !pointerLocked && !showHotspotList && !showModelWorkshop"
          type="button"
          @click="emit('engage-pointer-lock')"
          class="ml-1 px-2 py-1.5 rounded-lg text-[11px] text-gilt-200 hover:bg-white/10 inline-flex items-center gap-1 transition"
          title="开启鼠标锁定沉浸准星"
        >
          <Crosshair class="w-3.5 h-3.5 text-gilt-300" />
        </button>
      </div>

      <!-- Panoramic Preset Pills -->
      <div
        v-if="cameraMode === 'panoramic'"
        class="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-ink-950/78 backdrop-blur-md border border-gilt-300/20 shadow-lg whitespace-nowrap"
      >
        <button
          v-for="p in presets"
          :key="p.id"
          type="button"
          @click="emit('select-preset', p)"
          class="px-2.5 py-1 rounded-lg text-[11px] font-medium transition"
          :class="activePresetId === p.id ? 'bg-gilt-300/90 text-ink-950 font-semibold' : 'text-ivory-200/85 hover:bg-white/10'"
        >
          {{ p.label }}
        </button>
      </div>
    </div>

    <!-- Top-Right: Compact Lighting + Landmarks + Help Toggle -->
    <div class="flex items-center gap-1.5 pointer-events-auto whitespace-nowrap shrink-0">
      <div class="hidden md:flex items-center p-1 rounded-xl bg-ink-950/90 backdrop-blur-md border border-gilt-300/30 shadow-lg">
        <button
          type="button"
          @click="emit('select-lighting', 'morning')"
          class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
          :class="lightingPreset === 'morning' ? 'bg-gilt-200 text-ink-950 font-semibold' : 'text-ivory-200/80 hover:text-white'"
          title="清晨朝阳"
        >
          <Sunrise class="w-3.5 h-3.5" />
          <span class="hidden 2xl:inline">清晨</span>
        </button>
        <button
          type="button"
          @click="emit('select-lighting', 'noon')"
          class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
          :class="lightingPreset === 'noon' ? 'bg-ivory-100 text-ink-950 font-semibold' : 'text-ivory-200/80 hover:text-white'"
          title="正午明朗"
        >
          <Sun class="w-3.5 h-3.5" />
          <span class="hidden 2xl:inline">正午</span>
        </button>
        <button
          type="button"
          @click="emit('select-lighting', 'sunset')"
          class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
          :class="lightingPreset === 'sunset' ? 'bg-cinnabar-500 text-ivory-50 font-semibold' : 'text-ivory-200/80 hover:text-white'"
          title="黄昏晚霞"
        >
          <Sunset class="w-3.5 h-3.5" />
          <span class="hidden 2xl:inline">黄昏</span>
        </button>
      </div>

      <button
        v-if="isDevMode"
        type="button"
        @click="emit('toggle-render-quality')"
        class="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl backdrop-blur-md border text-xs font-medium shadow-lg transition"
        :class="
          renderQuality === 'cinema'
            ? 'bg-gilt-500/20 border-gilt-300/40 text-gilt-100'
            : 'bg-ink-950/80 border-white/15 text-ivory-200 hover:text-white'
        "
        title="切换电影级 HDR / 流畅模式"
      >
        <Sparkles class="w-3.5 h-3.5 text-gilt-300" />
      </button>

      <button
        v-if="isDevMode && hasModelSlots"
        type="button"
        @click="emit('toggle-model-workshop')"
        class="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl backdrop-blur-md border text-xs font-medium shadow-lg transition"
        :class="
          showModelWorkshop || activeGlbCount > 0
            ? 'bg-bronze-800/85 border-bronze-200/35 text-ivory-50'
            : 'bg-ink-950/80 border-white/15 text-ivory-200 hover:bg-ink-900'
        "
        title="模型工坊"
      >
        <Box class="w-3.5 h-3.5 text-gilt-300" />
      </button>

      <button
        type="button"
        @click="emit('toggle-hotspot-list')"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl backdrop-blur-md border text-xs font-medium shadow-lg transition"
        :class="
          showHotspotList
            ? 'bg-gilt-300 text-ink-950 border-gilt-300 font-semibold'
            : 'bg-ink-950/90 hover:bg-ink-950 border-gilt-300/35 text-gilt-100'
        "
      >
        <Compass class="w-3.5 h-3.5" :class="showHotspotList ? 'text-ink-950' : 'text-gilt-300'" />
        <span>导览 ({{ accessInfo.hotspots.length }})</span>
      </button>

      <button
        type="button"
        @click="emit('toggle-help')"
        class="p-2 rounded-xl backdrop-blur-md border shadow-lg transition"
        :class="
          showHelp
            ? 'bg-gilt-300 text-ink-950 border-gilt-300'
            : 'bg-ink-950/90 hover:bg-ink-950 border-gilt-300/30 text-ivory-100 hover:text-white'
        "
        title="显示/隐藏操作说明 (H)"
      >
        <HelpCircle class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
