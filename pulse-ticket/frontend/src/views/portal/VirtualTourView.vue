<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as THREE from 'three'
import { virtualTourApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import { useAuthStore } from '@/stores/auth'
import type { VirtualTourAccessVO, VirtualTourHotspotVO } from '@/types/api'
import { getSceneFactory } from '@/three/sceneRegistry'
import { CameraRig } from '@/three/CameraRig'
import { RenderPipeline } from '@/three/postProcessing'
import type {
  BakedLightmapState,
  CameraMode,
  CameraPreset,
  LightingPreset,
  ModelSlotSnapshot,
  ModelSlotTransform,
  RenderQuality,
  VirtualSceneHandle
} from '@/three/types'
import VirtualTourMiniMap from '@/components/VirtualTourMiniMap.vue'
import VirtualTourModelWorkshop from '@/components/VirtualTourModelWorkshop.vue'
import {
  ArrowLeft,
  Box,
  Compass,
  Crosshair,
  Eye,
  Footprints,
  Globe,
  HelpCircle,
  Loader2,
  MapPin,
  Navigation,
  ShieldAlert,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Ticket,
  X
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const toast = useToastStore()
const auth = useAuthStore()

const spotId = computed(() => Number(route.params.id))
const isDevMode = computed(() => route.query.dev === '1')
const isSanxingdui = computed(
  () => accessInfo.value?.sceneCode?.toUpperCase() === 'SANXINGDUI_MUSEUM'
)
const hotspotHintLabel = computed(() => (isSanxingdui.value ? '文物讲解' : '大殿讲解'))

// Access & lifecycle state
const phase = ref<'loading' | 'ready' | 'denied' | 'not-ready' | 'error'>('loading')
const sceneReady = ref(false)
const accessInfo = ref<VirtualTourAccessVO | null>(null)
const errorMessage = ref('')
let mountEpoch = 0

// 3D runtime refs
const canvasHost = ref<HTMLDivElement | null>(null)
const cameraMode = ref<CameraMode>('first-person')
const lightingPreset = ref<LightingPreset>('noon')
const pointerLocked = ref(false)
const presets = ref<CameraPreset[]>([])
const activePresetId = ref<string>('aerial-overview')

// Telemetry synced for HUD & MiniMap
const playerX = ref(0)
const playerZ = ref(6)
const playerYaw = ref(0)
const currentZone = ref('太和广场')

// Interactive UI panels
const selectedHotspot = ref<VirtualTourHotspotVO | null>(null)
const showHotspotList = ref(false)
const showModelWorkshop = ref(false)
const showHelp = ref(true)
const renderQuality = ref<RenderQuality>('cinema')
const modelSlots = ref<ModelSlotSnapshot[]>([])
const bakedLightmapState = ref<BakedLightmapState | null>(null)
const activeGlbCount = computed(() => modelSlots.value.filter((s) => s.status === 'glb').length)

let renderer: THREE.WebGLRenderer | null = null
let renderPipeline: RenderPipeline | null = null
let camera: THREE.PerspectiveCamera | null = null
let sceneHandle: VirtualSceneHandle | null = null
let cameraRig: CameraRig | null = null
let animFrameId: number | null = null
let unsubscribeSlots: (() => void) | null = null
let unsubscribeBaked: (() => void) | null = null
let activeHdriBlobUrl: string | null = null
const raycaster = new THREE.Raycaster()
const pointerNdc = new THREE.Vector2()

async function initThreeScene(info: VirtualTourAccessVO, epoch: number) {
  const host = canvasHost.value
  if (!host) return

  const factory = getSceneFactory(info.sceneCode)
  if (!factory) {
    phase.value = 'not-ready'
    errorMessage.value = '该景区 3D 场景尚未在前端注册，敬请期待。'
    return
  }

  const width = host.clientWidth || window.innerWidth
  const height = host.clientHeight || window.innerHeight

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(width, height)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  host.innerHTML = ''
  host.appendChild(renderer.domElement)

  camera = new THREE.PerspectiveCamera(58, width / height, 0.25, 1600)
  sceneHandle = factory(info.hotspots || [], { renderer })
  sceneHandle.applyLighting(lightingPreset.value)
  presets.value = sceneHandle.presets
  activePresetId.value = sceneHandle.presets[0]?.id ?? ''

  renderPipeline = new RenderPipeline(renderer, sceneHandle.scene, camera, width, height)
  renderPipeline.setQuality(renderQuality.value)
  renderPipeline.tuneForLighting(lightingPreset.value, info.sceneCode.toUpperCase() === 'SANXINGDUI_MUSEUM')

  unsubscribeSlots =
    sceneHandle.slotController?.onChange((snapshots) => {
      modelSlots.value = snapshots
    }) ?? null

  unsubscribeBaked =
    sceneHandle.bakedLightmap?.onChange((st) => {
      bakedLightmapState.value = st
    }) ?? null

  const assetTasks: Promise<unknown>[] = []
  if (sceneHandle.whenReady) {
    assetTasks.push(sceneHandle.whenReady)
  }
  if (info.customModelUrl) {
    assetTasks.push(sceneHandle.loadCustomGlb(info.customModelUrl))
  }

  cameraRig = new CameraRig(camera, renderer.domElement, sceneHandle, {
    onHotspotClick: (clientX, clientY) => handleCanvasClick(clientX, clientY),
    onModeChange: (m) => {
      cameraMode.value = m
    },
    onPointerLockChange: (locked) => {
      pointerLocked.value = locked
    }
  })

  // Wait behind the loading curtain for Cycles baked lightmap & GLB relics (capped at 3.2s)
  // so the user never sees a blank canvas, lighting jump, or procedural-to-GLB flash!
  if (assetTasks.length > 0) {
    await Promise.race([
      Promise.allSettled(assetTasks),
      new Promise<void>((resolve) => window.setTimeout(resolve, 3200))
    ])
  }
  if (epoch !== mountEpoch || !renderer || !sceneHandle || !camera) return

  // Pre-compile shaders & render the first final frame behind the overlay
  renderer.compile(sceneHandle.scene, camera)
  sceneHandle.update(0, 0)
  cameraRig.update(0)
  if (renderPipeline) {
    renderPipeline.render()
  } else {
    renderer.render(sceneHandle.scene, camera)
  }

  const clock = new THREE.Clock()
  let lastHudSync = 0

  const renderLoop = () => {
    animFrameId = window.requestAnimationFrame(renderLoop)
    const delta = clock.getDelta()
    const elapsed = clock.elapsedTime

    sceneHandle?.update(delta, elapsed)
    cameraRig?.update(delta)

    if (renderPipeline) {
      renderPipeline.render()
    } else if (renderer && sceneHandle && camera) {
      renderer.render(sceneHandle.scene, camera)
    }

    // Throttle reactive Vue telemetry updates (~15Hz) to preserve 60fps
    if (elapsed - lastHudSync > 0.065 && cameraRig) {
      lastHudSync = elapsed
      const tel = cameraRig.getTelemetry()
      playerX.value = tel.x
      playerZ.value = tel.z
      playerYaw.value = tel.yaw
      currentZone.value = tel.zoneName
    }
  }
  renderLoop()

  window.addEventListener('resize', handleResize)
  window.addEventListener('keydown', handleShortcutKey)

  // Present one composed frame before smoothly fading out the loading curtain
  window.requestAnimationFrame(() => {
    if (epoch === mountEpoch) {
      sceneReady.value = true
    }
  })
}

function handleResize() {
  if (!canvasHost.value || !renderer || !camera) return
  const w = canvasHost.value.clientWidth || window.innerWidth
  const h = canvasHost.value.clientHeight || window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  if (renderPipeline) {
    renderPipeline.resize(w, h)
  } else {
    renderer.setSize(w, h)
  }
}

function handleShortcutKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
  if (e.code === 'KeyV') {
    toggleCameraMode()
  } else if (e.code === 'KeyM') {
    toggleHotspotList()
  } else if (e.code === 'KeyH') {
    showHelp.value = !showHelp.value
  }
}

function handleCanvasClick(clientX: number, clientY: number) {
  if (!renderer || !camera || !sceneHandle) return
  const rect = renderer.domElement.getBoundingClientRect()
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1

  raycaster.setFromCamera(pointerNdc, camera)
  const hitTargets = sceneHandle.hotspots.map((h) => h.hitMesh)
  const hits = raycaster.intersectObjects(hitTargets, false)
  if (hits.length > 0) {
    const hotspotId = hits[0].object.userData?.hotspotId as string | undefined
    const matched = sceneHandle.hotspots.find((h) => h.data.id === hotspotId)
    if (matched) {
      selectedHotspot.value = matched.data
    }
  }
}

function switchCameraMode(mode: CameraMode) {
  if (!cameraRig) return
  if (mode === 'panoramic') {
    const p = presets.value.find((item) => item.id === activePresetId.value) ?? presets.value[0]
    cameraRig.setMode('panoramic', p)
  } else {
    cameraRig.setMode('first-person')
  }
  cameraMode.value = mode
}

function toggleCameraMode() {
  switchCameraMode(cameraMode.value === 'first-person' ? 'panoramic' : 'first-person')
}

function selectPreset(preset: CameraPreset) {
  activePresetId.value = preset.id
  cameraRig?.flyToPreset(preset)
}

function selectLighting(preset: LightingPreset) {
  lightingPreset.value = preset
  sceneHandle?.applyLighting(preset)
  renderPipeline?.tuneForLighting(preset, accessInfo.value?.sceneCode.toUpperCase() === 'SANXINGDUI_MUSEUM')
}

function toggleRenderQuality() {
  const next: RenderQuality = renderQuality.value === 'cinema' ? 'performance' : 'cinema'
  renderQuality.value = next
  renderPipeline?.setQuality(next)
  toast.info(next === 'cinema' ? '已切换电影级后期画质（HDR 泛光 + MSAA 抗锯齿）' : '已切换流畅性能模式（直出 WebGL 渲染）')
}

function toggleHotspotList() {
  showHotspotList.value = !showHotspotList.value
  if (showHotspotList.value) showModelWorkshop.value = false
}

function toggleModelWorkshop() {
  showModelWorkshop.value = !showModelWorkshop.value
  if (showModelWorkshop.value) showHotspotList.value = false
}

async function handleSlotFileLoad(payload: { slotId: string; file: File }) {
  const ok = await sceneHandle?.slotController?.loadLocalFileIntoSlot(payload.slotId, payload.file)
  if (ok) {
    toast.success(`高精模型 ${payload.file.name} 已自动居中落地并接入 PBR/IBL 光照`)
  } else {
    toast.error('模型解析失败，请确认为标准 .glb / .gltf 文件')
  }
}

async function handleHdriFileLoad(file: File) {
  if (!sceneHandle?.loadCustomHdri) return
  const blobUrl = URL.createObjectURL(file)
  const ok = await sceneHandle.loadCustomHdri(blobUrl)
  if (ok) {
    if (activeHdriBlobUrl) URL.revokeObjectURL(activeHdriBlobUrl)
    activeHdriBlobUrl = blobUrl
    toast.success(`已应用 HDRI 环境反射：${file.name}`)
  } else {
    URL.revokeObjectURL(blobUrl)
    toast.error('HDRI 文件解析失败，请确认使用标准 .hdr 文件')
  }
}

function handleSlotTransformUpdate(payload: { slotId: string; patch: Partial<ModelSlotTransform> }) {
  sceneHandle?.slotController?.updateSlotTransform(payload.slotId, payload.patch)
}

function handleSlotReset(slotId: string) {
  sceneHandle?.slotController?.resetSlotToProcedural(slotId)
  toast.info('已恢复为内置 PBR 精修模型')
}

function handleToggleBaked(enabled: boolean) {
  sceneHandle?.bakedLightmap?.setEnabled(enabled)
  toast.info(enabled ? '已启用 Blender Cycles 2K 离线烘焙光照（UV2 GI Lightmap）' : '已切换为实时程序化展厅（便于对比烘焙效果）')
}

function handleUpdateBakedIntensity(intensity: number) {
  sceneHandle?.bakedLightmap?.setIntensity(intensity)
}

function focusAndTeleport(hotspot: VirtualTourHotspotVO) {
  selectedHotspot.value = hotspot
  showHotspotList.value = false
  cameraRig?.teleportTo(
    hotspot.standX,
    hotspot.standZ,
    hotspot.lookAtX,
    hotspot.lookAtY,
    hotspot.lookAtZ
  )
}

function engagePointerLock() {
  cameraRig?.requestPointerLock()
  toast.info('已进入沉浸准星视角，按 Esc 键可随时释放鼠标')
}

function cleanupThree() {
  mountEpoch++
  sceneReady.value = false
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('keydown', handleShortcutKey)
  if (animFrameId !== null) {
    window.cancelAnimationFrame(animFrameId)
    animFrameId = null
  }
  unsubscribeSlots?.()
  unsubscribeSlots = null
  unsubscribeBaked?.()
  unsubscribeBaked = null
  modelSlots.value = []
  bakedLightmapState.value = null
  if (activeHdriBlobUrl) {
    URL.revokeObjectURL(activeHdriBlobUrl)
    activeHdriBlobUrl = null
  }
  cameraRig?.dispose()
  cameraRig = null
  renderPipeline?.dispose()
  renderPipeline = null
  sceneHandle?.dispose()
  sceneHandle = null
  if (renderer) {
    renderer.dispose()
    renderer.domElement.remove()
    renderer = null
  }
  camera = null
}

async function bootstrapTour() {
  const epoch = ++mountEpoch
  phase.value = 'loading'
  sceneReady.value = false
  errorMessage.value = ''
  try {
    const data = await virtualTourApi.getAccess(spotId.value)
    if (epoch !== mountEpoch) return
    accessInfo.value = data
    phase.value = 'ready'
    window.requestAnimationFrame(() => {
      if (epoch === mountEpoch) {
        void initThreeScene(data, epoch)
      }
    })
  } catch (e: unknown) {
    if (epoch !== mountEpoch) return
    const msg = e instanceof Error ? e.message : '加载 3D 虚拟景点失败'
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
onUnmounted(cleanupThree)
watch(spotId, () => {
  cleanupThree()
  selectedHotspot.value = null
  showHotspotList.value = false
  showModelWorkshop.value = false
  cameraMode.value = 'first-person'
  bootstrapTour()
})
</script>

<template>
  <div class="relative w-screen h-screen overflow-hidden bg-[#0f172a] text-white select-none">
    <!-- Smooth Pre-Rendered Loading Curtain (stays opaque until baked hall + GLBs render first frame, then fades out cleanly) -->
    <Transition
      leave-active-class="transition-opacity duration-300 ease-out"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="!sceneReady && (phase === 'loading' || phase === 'ready')"
        class="absolute inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-br from-ink-900 via-[#1b2235] to-cinnabar-700/90 px-4 text-center"
      >
        <Loader2 class="w-10 h-10 text-amber-300 animate-spin mb-4" />
        <h1 class="font-serif text-2xl font-bold tracking-wide text-amber-100">正在构建 3D 虚拟实景展馆…</h1>
        <p class="text-xs text-slate-300 mt-2">正在加载 Cycles 烘焙光影与高精文物建筑模型</p>
      </div>
    </Transition>

    <!-- Ticket Required Gate (403) -->
    <div
      v-if="phase === 'denied'"
      class="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-ink-900 via-[#1a2234] to-[#3a1818] px-4"
    >
      <div class="max-w-md w-full bg-white/10 backdrop-blur-xl border border-amber-200/25 rounded-3xl p-8 text-center shadow-2xl">
        <div class="w-14 h-14 rounded-2xl bg-cinnabar-600/90 text-amber-100 mx-auto flex items-center justify-center mb-4 shadow-lg">
          <ShieldAlert class="w-7 h-7" />
        </div>
        <h1 class="font-serif text-2xl font-bold text-amber-100">需先获取本景点 3D 参观票</h1>
        <p class="text-sm text-slate-200/90 mt-3 leading-relaxed">
          {{ errorMessage }}
        </p>
        <p class="text-xs text-amber-200/75 mt-2">
          使用当前登录账号获取该景区 3D 虚拟参观通票后，即可不限时段随时畅游。
        </p>
        <div class="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            @click="router.push(`/spots/${spotId}`)"
            class="px-5 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow"
          >
            <Ticket class="w-4 h-4" />
            前往抢票预约
          </button>
          <button
            @click="router.push('/orders')"
            class="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-medium"
          >
            查看我的门票
          </button>
        </div>
      </div>
    </div>

    <!-- Scene Coming Soon (404) / Generic Error -->
    <div
      v-else-if="phase === 'not-ready' || phase === 'error'"
      class="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-ink-900 via-ink-800 to-slate-900 px-4"
    >
      <div class="max-w-lg w-full bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center shadow-2xl">
        <div class="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-300 mx-auto flex items-center justify-center mb-4">
          <Sparkles class="w-7 h-7" />
        </div>
        <h1 class="font-serif text-2xl font-bold text-white">
          {{ phase === 'not-ready' ? '3D 虚拟建模场景筹备中' : '无法进入 3D 场景' }}
        </h1>
        <p class="text-sm text-slate-300 mt-3">{{ errorMessage }}</p>
        <div class="mt-7 flex flex-wrap gap-2.5 justify-center">
          <button
            v-if="Number.isFinite(spotId) && spotId > 0"
            @click="router.push(`/spots/${spotId}`)"
            class="px-4 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-sm font-semibold transition"
          >
            返回当前景区详情
          </button>
          <button
            @click="router.push('/spots/1')"
            class="px-4 py-2.5 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-ink-900 text-sm font-semibold transition"
          >
            体验故宫 3D 漫游
          </button>
          <button
            @click="router.push('/spots/4')"
            class="px-4 py-2.5 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-ink-900 text-sm font-semibold transition"
          >
            体验三星堆 3D 漫游
          </button>
          <button
            @click="router.push('/')"
            class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-medium transition"
          >
            返回景区大厅
          </button>
        </div>
      </div>
    </div>

    <!-- Full-Viewport Three.js WebGL Canvas -->
    <div ref="canvasHost" class="w-full h-full cursor-grab active:cursor-grabbing"></div>

    <!-- PointerLock Reticle (only when locked in First-Person) -->
    <div
      v-if="phase === 'ready' && cameraMode === 'first-person' && pointerLocked"
      class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
    >
      <div class="w-3 h-3 rounded-full border-2 border-amber-200/90 bg-cinnabar-500/60 shadow"></div>
    </div>

    <!-- Floating Glassmorphic Imperial HUD (appears smoothly once first composed frame is ready) -->
    <template v-if="phase === 'ready' && sceneReady && accessInfo">
      <!-- Unified Responsive Top Bar (prevents overlap at any viewport width) -->
      <div class="fixed top-3 inset-x-3 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <!-- Top-Left: Back + Title + Ticket Admission Badge + Live Zone -->
        <div class="flex flex-col gap-1.5 min-w-0 max-w-full sm:max-w-[390px] xl:max-w-[440px] pointer-events-auto">
          <div class="flex items-center gap-2 min-w-0">
            <button
              @click="router.push('/orders')"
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
              @click="handleToggleBaked(!bakedLightmapState.enabled)"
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
              @click="switchCameraMode('first-person')"
              class="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
              :class="
                cameraMode === 'first-person'
                  ? 'bg-cinnabar-600 text-white shadow'
                  : 'text-slate-300 hover:text-white'
              "
            >
              <Footprints class="w-3.5 h-3.5" />
              第一人称漫游
            </button>
            <button
              type="button"
              @click="switchCameraMode('panoramic')"
              class="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
              :class="
                cameraMode === 'panoramic'
                  ? 'bg-amber-500 text-ink-900 shadow'
                  : 'text-slate-300 hover:text-white'
              "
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
              @click="selectPreset(p)"
              class="px-2.5 py-1 rounded-lg text-[11px] font-medium transition"
              :class="
                activePresetId === p.id
                  ? 'bg-amber-400/90 text-ink-900 font-semibold'
                  : 'text-slate-200 hover:bg-white/10'
              "
            >
              {{ p.label }}
            </button>
          </div>

          <!-- First-Person Optional PointerLock Button (auto-hides while drawers open to prevent overlap) -->
          <button
            v-else-if="!pointerLocked && !showHotspotList && !showModelWorkshop"
            type="button"
            @click="engagePointerLock"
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
              @click="selectLighting('morning')"
              class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
              :class="lightingPreset === 'morning' ? 'bg-amber-200 text-ink-900 font-semibold' : 'text-slate-300 hover:text-white'"
              title="清晨朝阳"
            >
              <Sunrise class="w-3.5 h-3.5" />
              <span class="hidden xl:inline">清晨</span>
            </button>
            <button
              type="button"
              @click="selectLighting('noon')"
              class="px-2 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition"
              :class="lightingPreset === 'noon' ? 'bg-sky-200 text-ink-900 font-semibold' : 'text-slate-300 hover:text-white'"
              title="正午明朗"
            >
              <Sun class="w-3.5 h-3.5" />
              <span class="hidden xl:inline">正午</span>
            </button>
            <button
              type="button"
              @click="selectLighting('sunset')"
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
            @click="toggleRenderQuality"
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
            v-if="isDevMode && modelSlots.length > 0"
            type="button"
            @click="toggleModelWorkshop"
            class="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl backdrop-blur-md border text-xs font-medium shadow-lg transition"
            :class="
              showModelWorkshop || activeGlbCount > 0
                ? 'bg-emerald-950/85 border-emerald-400/45 text-emerald-100 hover:bg-emerald-900/85'
                : 'bg-ink-900/80 border-white/15 text-slate-200 hover:bg-ink-900'
            "
            title="导入/替换高精 .glb 文物与古建模型（免 Blender）"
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
            @click="toggleHotspotList"
            class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ink-900/80 hover:bg-ink-900 backdrop-blur-md border border-amber-200/30 text-xs font-medium text-amber-100 shadow-lg transition"
          >
            <Compass class="w-3.5 h-3.5 text-amber-300" />
            <span>导览 ({{ accessInfo.hotspots.length }})</span>
          </button>

          <button
            type="button"
            @click="showHelp = !showHelp"
            class="p-2 rounded-xl bg-ink-900/80 hover:bg-ink-900 backdrop-blur-md border border-white/15 text-slate-200 shadow-lg"
            title="显示/隐藏操作说明 (H)"
          >
            <HelpCircle class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- High-Detail GLB Model Workshop Drawer (dev mode only: ?dev=1) -->
      <VirtualTourModelWorkshop
        v-if="isDevMode && showModelWorkshop && modelSlots.length > 0"
        :spot-name="accessInfo.spotName"
        :slots="modelSlots"
        :baked-lightmap="bakedLightmapState"
        :is-admin="auth.isAdmin"
        @close="showModelWorkshop = false"
        @load-file="handleSlotFileLoad"
        @load-hdri="handleHdriFileLoad"
        @update-transform="handleSlotTransformUpdate"
        @reset-slot="handleSlotReset"
        @toggle-baked="handleToggleBaked"
        @update-baked-intensity="handleUpdateBakedIntensity"
      />

      <!-- Landmarks Quick-Jump Popover -->
      <div
        v-if="showHotspotList"
        class="fixed top-28 xl:top-16 right-3 sm:right-4 z-30 w-72 max-h-[calc(100vh-8.5rem)] xl:max-h-[65vh] overflow-y-auto bg-ink-900/92 backdrop-blur-xl border border-amber-200/25 rounded-2xl p-3 shadow-2xl space-y-1.5"
      >
        <div class="flex items-center justify-between px-2 py-1 border-b border-white/10">
          <span class="font-serif text-sm font-bold text-amber-100">{{ accessInfo.spotName }} · 导览地标</span>
          <button @click="showHotspotList = false" class="text-slate-400 hover:text-white">
            <X class="w-4 h-4" />
          </button>
        </div>
        <button
          v-for="h in accessInfo.hotspots"
          :key="h.id"
          type="button"
          @click="focusAndTeleport(h)"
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
            @click="selectedHotspot = null"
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
            @click="focusAndTeleport(selectedHotspot)"
            class="px-3.5 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow"
          >
            <Navigation class="w-3.5 h-3.5" />
            瞬移至此近观
          </button>
          <button
            type="button"
            @click="switchCameraMode(cameraMode === 'first-person' ? 'panoramic' : 'first-person')"
            class="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Eye class="w-3.5 h-3.5" />
            切换{{ cameraMode === 'first-person' ? '全景鸟瞰' : '第一人称' }}
          </button>
        </div>
      </div>

      <!-- Compact Controls Hint (Bottom-Left when no hotspot drawer open) -->
      <div
        v-else-if="showHelp"
        class="fixed bottom-4 left-4 z-20 bg-ink-900/75 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 text-[11px] text-slate-200 shadow-xl space-y-1 max-w-xs"
      >
        <div class="font-semibold text-amber-200 flex items-center justify-between">
          <span>{{ cameraMode === 'first-person' ? '第一人称漫游操控' : '全景鸟瞰操控' }}</span>
          <button @click="showHelp = false" class="text-slate-400 hover:text-white ml-4">
            <X class="w-3 h-3" />
          </button>
        </div>
        <template v-if="cameraMode === 'first-person'">
          <div><kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">W A S D</kbd> / 方向键漫步 · <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">Shift</kbd> 疾步</div>
          <div>按住左键拖拽环视 · 点击金色浮标查看{{ hotspotHintLabel }}</div>
          <div>按 <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">V</kbd> 平滑切换全景鸟瞰视角</div>
        </template>
        <template v-else>
          <div>左键拖拽 360° 环绕 · 滚轮缩放 · 右键平移</div>
          <div>点击顶部机位胶囊可飞往经典打卡机位</div>
          <div>按 <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono">V</kbd> 平滑飞回第一人称站立点</div>
        </template>
      </div>

      <!-- Bottom-Right: Live 2D Axis Mini-Map (auto-hides while drawers open to prevent overlap) -->
      <div v-if="!showModelWorkshop && !showHotspotList" class="fixed bottom-4 right-4 z-20 hidden sm:block">
        <VirtualTourMiniMap
          :scene-code="accessInfo.sceneCode"
          :player-x="playerX"
          :player-z="playerZ"
          :player-yaw="playerYaw"
          :hotspots="accessInfo.hotspots"
          :active-hotspot-id="selectedHotspot?.id"
          @select-hotspot="focusAndTeleport"
        />
      </div>
    </template>
  </div>
</template>
