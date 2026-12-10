<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage, virtualTourApi } from '@/api'
import { useVirtualTourEngine } from '@/composables/useVirtualTourEngine'
import { useAuthStore } from '@/stores/auth'
import { resolveBackLabel, resolveSafeBackPath } from '@/utils/navigation'
import type { VirtualTourAccessVO, VirtualTourHotspotVO } from '@/types/virtualTour'
import VirtualTourGateOverlay from '@/components/virtual-tour/VirtualTourGateOverlay.vue'
import VirtualTourHudBar from '@/components/virtual-tour/VirtualTourHudBar.vue'
import VirtualTourHotspotPanel from '@/components/virtual-tour/VirtualTourHotspotPanel.vue'
import VirtualTourMiniMap from '@/components/virtual-tour/VirtualTourMiniMap.vue'

// Dev-only Model Workshop is split into an async chunk so normal tourists never download it
const VirtualTourModelWorkshop = defineAsyncComponent(
  () => import('@/components/virtual-tour/VirtualTourModelWorkshop.vue')
)

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const spotId = computed(() => Number(route.params.id))
const isDevMode = computed(() => route.query.dev === '1')
const exitPath = computed(() =>
  resolveSafeBackPath(route.query.from, Number.isFinite(spotId.value) && spotId.value > 0 ? `/spots/${spotId.value}` : '/')
)
const exitLabel = computed(() => resolveBackLabel(exitPath.value, '退出展馆'))

const phase = ref<'loading' | 'ready' | 'denied' | 'not-ready' | 'error'>('loading')
const accessInfo = ref<VirtualTourAccessVO | null>(null)
const errorMessage = ref('')
const canvasHost = ref<HTMLDivElement | null>(null)

// Interactive overlay panels (Help defaults to collapsed for unobstructed 3D viewport)
const selectedHotspot = ref<VirtualTourHotspotVO | null>(null)
const showHotspotList = ref(false)
const showModelWorkshop = ref(false)
const showHelp = ref(false)

let mountEpoch = 0

function toggleHotspotList() {
  showHotspotList.value = !showHotspotList.value
  if (showHotspotList.value) showModelWorkshop.value = false
}

function toggleModelWorkshop() {
  showModelWorkshop.value = !showModelWorkshop.value
  if (showModelWorkshop.value) showHotspotList.value = false
}

const engine = useVirtualTourEngine(canvasHost, {
  onSelectHotspot: (hotspot) => {
    selectedHotspot.value = hotspot
  },
  onToggleHotspotList: toggleHotspotList,
  onToggleHelp: () => {
    showHelp.value = !showHelp.value
  },
  onSceneUnsupported: (message) => {
    phase.value = 'not-ready'
    errorMessage.value = message
  }
})

function focusAndTeleport(hotspot: VirtualTourHotspotVO) {
  selectedHotspot.value = hotspot
  showHotspotList.value = false
  engine.teleportToHotspot(hotspot)
}

async function bootstrapTour() {
  const epoch = ++mountEpoch
  phase.value = 'loading'
  errorMessage.value = ''
  try {
    const data = await virtualTourApi.getAccess(spotId.value)
    if (epoch !== mountEpoch) return
    accessInfo.value = data
    phase.value = 'ready'
    window.requestAnimationFrame(() => {
      if (epoch === mountEpoch) {
        void engine.mountScene(data, () => epoch === mountEpoch)
      }
    })
  } catch (e: unknown) {
    if (epoch !== mountEpoch) return
    const msg = getErrorMessage(e, '加载 3D 虚拟展馆失败')
    errorMessage.value = msg
    if (msg.includes('有效电子门票') || msg.includes('先购票')) {
      phase.value = 'denied'
    } else if (msg.includes('筹备中')) {
      phase.value = 'not-ready'
    } else {
      phase.value = 'error'
    }
  }
}

onMounted(bootstrapTour)
onUnmounted(() => {
  mountEpoch++
})

watch(spotId, () => {
  mountEpoch++
  engine.disposeEngine()
  selectedHotspot.value = null
  showHotspotList.value = false
  showModelWorkshop.value = false
  bootstrapTour()
})
</script>

<template>
  <div class="relative w-screen h-screen overflow-hidden bg-ink-950 text-ivory-50 select-none">
    <VirtualTourGateOverlay
      :phase="phase"
      :scene-ready="engine.sceneReady.value"
      :spot-id="spotId"
      :error-message="errorMessage"
    />

    <!-- Full-Viewport Three.js WebGL Canvas -->
    <div ref="canvasHost" class="w-full h-full cursor-grab active:cursor-grabbing"></div>

    <!-- PointerLock Reticle -->
    <div
      v-if="phase === 'ready' && engine.cameraMode.value === 'first-person' && engine.pointerLocked.value"
      class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
    >
      <div class="w-3 h-3 rounded-full border-2 border-gilt-200/90 bg-cinnabar-600/70 shadow"></div>
    </div>

    <!-- Streamlined Single-Row Floating HUD -->
    <template v-if="phase === 'ready' && engine.sceneReady.value && accessInfo">
      <VirtualTourHudBar
        :access-info="accessInfo"
        :exit-label="exitLabel"
        :current-zone="engine.currentZone.value"
        :camera-mode="engine.cameraMode.value"
        :lighting-preset="engine.lightingPreset.value"
        :pointer-locked="engine.pointerLocked.value"
        :presets="engine.presets.value"
        :active-preset-id="engine.activePresetId.value"
        :show-hotspot-list="showHotspotList"
        :show-model-workshop="showModelWorkshop"
        :show-help="showHelp"
        :is-dev-mode="isDevMode"
        :render-quality="engine.renderQuality.value"
        :has-model-slots="engine.modelSlots.value.length > 0"
        :active-glb-count="engine.activeGlbCount.value"
        :baked-lightmap-state="engine.bakedLightmapState.value"
        @exit="router.push(exitPath)"
        @switch-camera-mode="engine.switchCameraMode"
        @select-preset="engine.selectPreset"
        @engage-pointer-lock="engine.engagePointerLock"
        @select-lighting="engine.selectLighting"
        @toggle-render-quality="engine.toggleRenderQuality"
        @toggle-model-workshop="toggleModelWorkshop"
        @toggle-hotspot-list="toggleHotspotList"
        @toggle-help="showHelp = !showHelp"
        @toggle-baked="engine.toggleBaked"
      />

      <VirtualTourModelWorkshop
        v-if="isDevMode && showModelWorkshop && engine.modelSlots.value.length > 0"
        :spot-name="accessInfo.spotName"
        :slots="engine.modelSlots.value"
        :baked-lightmap="engine.bakedLightmapState.value"
        :is-admin="auth.isAdmin"
        @close="showModelWorkshop = false"
        @load-file="engine.loadSlotFile"
        @load-hdri="engine.loadHdriFile"
        @update-transform="engine.updateSlotTransform"
        @reset-slot="engine.resetSlot"
        @toggle-baked="engine.toggleBaked"
        @update-baked-intensity="engine.updateBakedIntensity"
      />

      <VirtualTourHotspotPanel
        :spot-name="accessInfo.spotName"
        :hotspots="accessInfo.hotspots"
        :selected-hotspot="selectedHotspot"
        :show-hotspot-list="showHotspotList"
        :show-help="showHelp"
        :camera-mode="engine.cameraMode.value"
        :hotspot-hint-label="engine.hotspotHintLabel.value"
        @close-hotspot-list="showHotspotList = false"
        @close-selected-hotspot="selectedHotspot = null"
        @close-help="showHelp = false"
        @teleport="focusAndTeleport"
        @toggle-camera-mode="engine.toggleCameraMode"
      />

      <div v-if="!showModelWorkshop && !showHotspotList" class="fixed bottom-4 right-4 z-20 hidden sm:block">
        <VirtualTourMiniMap
          :scene-code="accessInfo.sceneCode"
          :player-x="engine.playerX.value"
          :player-z="engine.playerZ.value"
          :player-yaw="engine.playerYaw.value"
          :hotspots="accessInfo.hotspots"
          :active-hotspot-id="selectedHotspot?.id"
          @select-hotspot="focusAndTeleport"
        />
      </div>
    </template>
  </div>
</template>
