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
  Sunset,
  Ticket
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
  currentZone: string
  cameraMode: CameraMode
  lightingPreset: LightingPreset
  pointerLocked: boolean
  presets: CameraPreset[]
  activePresetId: string
  showHotspotList: boolean
  showModelWorkshop: boolean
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
  <div class="fixed top-3 inset-x-3 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
    <!-- Top-Left: Back + Title + Admission Badge + Live Zone -->
    <div class="flex flex-col gap-1.5 min-w-0 max-w-full sm:max-w-[390px] xl:max-w-[440px] pointer-events-auto">
      <div class="flex items-center gap-2 min-w-0">
        <button
          type="button"
          @click="emit('exit')"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ink-900/80 hover:bg-ink-900 backdrop-blur-md border border-white/15 text-xs font-medium text-white shadow-lg transition whitespace-nowrap shrink-0"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          退出漫游
        </button>
        <div
          class="px-3 py-2 rounded-xl bg-ink-900/80 backdrop-blur-md border border-amber-200/25 shadow-lg min-w-0"
          :title="accessInfo.sceneTitle"
        >
          <div class="font-serif text-xs sm:text-sm font-bold text-amber-100 leading-tight truncate">
            {{ accessInfo.sceneTitle }}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span
          v-if="accessInfo.accessMode === 'TICKET_HOLDER'"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-400/35 text-emerald-200 backdrop-blur-md shadow whitespace-nowrap"
        >
          <Ticket class="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          电子票 <code class="font-mono font-semibold">{{ accessInfo.ticketCode }}</code> · {{ accessInfo.visitorName }}
        </span>
        <span
          v-else
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-300/40 text-amber-200 backdrop-blur-md shadow whitespace-nowrap"
        >
          <Sparkles class="w-3.5 h-3.5 text-amber-300 shrink-0" />
          管理员 3D 预览模式
        </span>

        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ink-900/75 border border-white/15 text-slate-200 backdrop-blur-md whitespace-nowrap">
          <MapPin class="w-3 h-3 text-cinnabar-500 shrink-0" />
          {{ currentZone }}
        </span>

        <button
          v-if="isDevMode && bakedLightmapState?.ready"
          type="button"
          @click="emit('toggle-baked', !bakedLightmapState.enabled)"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border backdrop-blur-md shadow whitespace-nowrap transition"
          :class="
            bakedLightmapState.enabled
              ? 'bg-amber-950/85 border-amber-300/45 text-amber-200 hover:bg-amber-900/85'
              : 'bg-ink-900/75 border-white/20 text-slate-300 hover:text-white'
          "
          title="一键对比 Blender Cycles 离线光照烘焙 vs 实时渲染"
        >
          <Sparkles class="w-3 h-3 text-amber-300 shrink-0" />
          {{ bakedLightmapState.enabled ? 'Cycles GI 烘焙中' : '实时模式（点此切烘焙）' }}
        </button>
      </div>
    </div>

    <!-- Top-Center: First-Person <-> Panoramic Switcher + Contextual Presets -->
    <div class="flex flex-col items-center gap-2 pointer-events-auto">
      <div class="flex items-center p-1 rounded-2xl bg-ink-900/85 backdrop-blur-md border border-amber-200/30 shadow-2xl whitespace-nowrap">
        <button
          type="button"
          @click="emit('switch-camera-mode', 'first-person')"
          class="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
          :class="cameraMode === 'first-person' ? 'bg-cinnabar-600 text-white shadow' : 'text-slate-300 hover:text-white'"
        >
          <Footprints class="w-3.5 h-3.5" />
          第一人称漫游
        </button>
        <button
          type="button"
          @click="emit('switch-camera-mode', 'panoramic')"
          class="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
          :class="cameraMode === 'panoramic' ? 'bg-amber-500 text-ink-900 shadow' : 'text-slate-300 hover:text-white'"
        >
          <Globe class="w-3.5 h-3.5" />
          全景鸟瞰
        </button>
        <span class="hidden sm:inline-block px-2 text-[10px] font-mono text-amber-200/75">[V]</span>
      </div>

      <!-- Panoramic Preset Pills -->
      <div
        v-if="cameraMode === 'panoramic'"
        class="flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-ink-900/75 backdrop-blur-md border border-white/15 shadow-lg whitespace-nowrap"
      >
        <button
          v-for="p in presets"
          :key="p.id"
          type="button"
          @click="emit('select-preset', p)"
          class="px-2.5 py-1 rounded-lg text-[11px] font-medium transition"
          :class="activePresetId === p.id ? 'bg-amber-400/90 text-ink-900 font-semibold' : 'text-slate-200 hover:bg-white/10'"
        >
          {{ p.label }}
        </button>
      </div>

      <!-- First-Person Optional PointerLock Button -->
      <button
        v-else-if="!pointerLocked && !showHotspotList && !showModelWorkshop"
        type="button"
        @click="emit('engage-pointer-lock')"
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ink-900/75 hover:bg-ink-900 border border-white/15 text-[11px] text-amber-100 backdrop-blur-md shadow transition whitespace-nowrap"
      >
        <Crosshair class="w-3 h-3 text-amber-300" />
        开启沉浸准星（指针锁定）
      </button>
    </div>

    <!-- Top-Right: Lighting Presets & Landmarks Drawer Toggle -->
    <div class="flex items-center gap-1.5 pointer-events-auto whitespace-nowrap">
      <div class="flex items-center p-1 rounded-xl bg-ink-900/80 backdrop-blur-md border border-white/15 shadow-lg">
        <button
          type="button"
          @click="emit('select-lighting', 'morning')"
          class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
          :class="lightingPreset === 'morning' ? 'bg-amber-200 text-ink-900 font-semibold' : 'text-slate-300 hover:text-white'"
          title="清晨朝阳"
        >
          <Sunrise class="w-3.5 h-3.5" />
          <span class="hidden xl:inline">清晨</span>
        </button>
        <button
          type="button"
          @click="emit('select-lighting', 'noon')"
          class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
          :class="lightingPreset === 'noon' ? 'bg-sky-200 text-ink-900 font-semibold' : 'text-slate-300 hover:text-white'"
          title="正午明朗"
        >
          <Sun class="w-3.5 h-3.5" />
          <span class="hidden xl:inline">正午</span>
        </button>
        <button
          type="button"
          @click="emit('select-lighting', 'sunset')"
          class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
          :class="lightingPreset === 'sunset' ? 'bg-orange-400 text-ink-900 font-semibold' : 'text-slate-300 hover:text-white'"
          title="黄昏晚霞"
        >
          <Sunset class="w-3.5 h-3.5" />
          <span class="hidden xl:inline">黄昏</span>
        </button>
      </div>

      <button
        v-if="isDevMode"
        type="button"
        @click="emit('toggle-render-quality')"
        class="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl backdrop-blur-md border text-xs font-medium shadow-lg transition"
        :class="
          renderQuality === 'cinema'
            ? 'bg-amber-500/20 border-amber-300/45 text-amber-100 hover:bg-amber-500/30'
            : 'bg-ink-900/80 border-white/15 text-slate-300 hover:text-white'
        "
        title="切换电影级 HDR 后期泛光 / 流畅渲染模式"
      >
        <Sparkles class="w-3.5 h-3.5 text-amber-300" />
        <span class="hidden 2xl:inline">{{ renderQuality === 'cinema' ? '电影画质' : '流畅模式' }}</span>
      </button>

      <button
        v-if="isDevMode && hasModelSlots"
        type="button"
        @click="emit('toggle-model-workshop')"
        class="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl backdrop-blur-md border text-xs font-medium shadow-lg transition"
        :class="
          showModelWorkshop || activeGlbCount > 0
            ? 'bg-emerald-950/85 border-emerald-400/45 text-emerald-100 hover:bg-emerald-900/85'
            : 'bg-ink-900/80 border-white/15 text-slate-200 hover:bg-ink-900'
        "
        title="导入/替换高精 .glb 文物与古建模型"
      >
        <Box class="w-3.5 h-3.5 text-emerald-300" />
        <span class="hidden lg:inline">模型工坊</span>
        <span
          v-if="activeGlbCount > 0"
          class="px-1.5 py-0.2 rounded-full bg-emerald-400/25 text-[10px] font-bold text-emerald-200"
        >
          {{ activeGlbCount }}
        </span>
      </button>

      <button
        type="button"
        @click="emit('toggle-hotspot-list')"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ink-900/80 hover:bg-ink-900 backdrop-blur-md border border-amber-200/30 text-xs font-medium text-amber-100 shadow-lg transition"
      >
        <Compass class="w-3.5 h-3.5 text-amber-300" />
        <span>导览 ({{ accessInfo.hotspots.length }})</span>
      </button>

      <button
        type="button"
        @click="emit('toggle-help')"
        class="p-2 rounded-xl bg-ink-900/80 hover:bg-ink-900 backdrop-blur-md border border-white/15 text-slate-200 shadow-lg"
        title="显示/隐藏操作说明 (H)"
      >
        <HelpCircle class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
