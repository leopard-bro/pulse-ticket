import { computed, onUnmounted, ref, type Ref } from 'vue'
import * as THREE from 'three'
import { useToastStore } from '@/stores/toast'
import { CameraRig } from '@/three/CameraRig'
import { RenderPipeline } from '@/three/postProcessing'
import { loadSceneFactory } from '@/three/sceneRegistry'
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
import type { VirtualTourAccessVO, VirtualTourHotspotVO } from '@/types/virtualTour'

export interface VirtualTourEngineCallbacks {
  onSelectHotspot: (hotspot: VirtualTourHotspotVO) => void
  onToggleHotspotList: () => void
  onToggleHelp: () => void
  onSceneUnsupported: (message: string) => void
}

/**
 * Pure Three.js runtime composable for VirtualTourView.
 * Owns WebGLRenderer, RenderPipeline, CameraRig, shader pre-compilation,
 * throttled 15Hz HUD telemetry, raycasting, and deterministic resource teardown.
 */
export function useVirtualTourEngine(
  canvasHost: Ref<HTMLDivElement | null>,
  callbacks: VirtualTourEngineCallbacks
) {
  const toast = useToastStore()

  const sceneReady = ref(false)
  const cameraMode = ref<CameraMode>('first-person')
  const lightingPreset = ref<LightingPreset>('noon')
  const pointerLocked = ref(false)
  const presets = ref<CameraPreset[]>([])
  const activePresetId = ref('')
  const renderQuality = ref<RenderQuality>('cinema')
  const hotspotHintLabel = ref('地标讲解')

  // Throttled telemetry for HUD & MiniMap
  const playerX = ref(0)
  const playerZ = ref(6)
  const playerYaw = ref(0)
  const currentZone = ref('')

  // Dev workshop / Cycles GI state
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
      callbacks.onToggleHotspotList()
    } else if (e.code === 'KeyH') {
      callbacks.onToggleHelp()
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
        callbacks.onSelectHotspot(matched.data)
      }
    }
  }

  async function mountScene(info: VirtualTourAccessVO, isStillCurrent: () => boolean) {
    const host = canvasHost.value
    if (!host) return

    const factory = await loadSceneFactory(info.sceneCode)
    if (!isStillCurrent()) return
    if (!factory) {
      callbacks.onSceneUnsupported('该景区 3D 场景尚未在前端注册，敬请期待。')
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
    hotspotHintLabel.value = sceneHandle.meta.hotspotHintLabel
    currentZone.value = sceneHandle.meta.defaultZoneName
    sceneHandle.applyLighting(lightingPreset.value)
    presets.value = sceneHandle.presets
    activePresetId.value = sceneHandle.presets[0]?.id ?? ''

    renderPipeline = new RenderPipeline(renderer, sceneHandle.scene, camera, width, height)
    renderPipeline.setQuality(renderQuality.value)
    renderPipeline.tuneForLighting(lightingPreset.value, sceneHandle.meta.isInteriorMuseum)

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
      onHotspotClick: handleCanvasClick,
      onModeChange: (m) => {
        cameraMode.value = m
      },
      onPointerLockChange: (locked) => {
        pointerLocked.value = locked
      }
    })

    // Wait behind opaque curtain for Cycles baked hall & manifest GLBs (capped at 3.2s)
    if (assetTasks.length > 0) {
      await Promise.race([
        Promise.allSettled(assetTasks),
        new Promise<void>((resolve) => window.setTimeout(resolve, 3200))
      ])
    }
    if (!isStillCurrent() || !renderer || !sceneHandle || !camera) return

    // Pre-compile shaders & render first composed frame behind curtain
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

    window.requestAnimationFrame(() => {
      if (isStillCurrent()) {
        sceneReady.value = true
      }
    })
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
    renderPipeline?.tuneForLighting(preset, Boolean(sceneHandle?.meta.isInteriorMuseum))
  }

  function toggleRenderQuality() {
    const next: RenderQuality = renderQuality.value === 'cinema' ? 'performance' : 'cinema'
    renderQuality.value = next
    renderPipeline?.setQuality(next)
    toast.info(
      next === 'cinema'
        ? '已切换电影级后期画质（HDR 泛光 + MSAA 抗锯齿）'
        : '已切换流畅性能模式（直出 WebGL 渲染）'
    )
  }

  function teleportToHotspot(hotspot: VirtualTourHotspotVO) {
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

  async function loadSlotFile(payload: { slotId: string; file: File }) {
    const ok = await sceneHandle?.slotController?.loadLocalFileIntoSlot(payload.slotId, payload.file)
    if (ok) {
      toast.success(`高精模型 ${payload.file.name} 已自动居中落地并接入 PBR/IBL 光照`)
    } else {
      toast.error('模型解析失败，请确认为标准 .glb / .gltf 文件')
    }
  }

  async function loadHdriFile(file: File) {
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

  function updateSlotTransform(payload: { slotId: string; patch: Partial<ModelSlotTransform> }) {
    sceneHandle?.slotController?.updateSlotTransform(payload.slotId, payload.patch)
  }

  function resetSlot(slotId: string) {
    sceneHandle?.slotController?.resetSlotToProcedural(slotId)
    toast.info('已恢复为内置 PBR 精修模型')
  }

  function toggleBaked(enabled: boolean) {
    sceneHandle?.bakedLightmap?.setEnabled(enabled)
    toast.info(
      enabled
        ? '已启用 Blender Cycles 2K 离线烘焙光照（UV2 GI Lightmap）'
        : '已切换为实时程序化展厅（便于对比烘焙效果）'
    )
  }

  function updateBakedIntensity(intensity: number) {
    sceneHandle?.bakedLightmap?.setIntensity(intensity)
  }

  function disposeEngine() {
    sceneReady.value = false
    cameraMode.value = 'first-person'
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

  onUnmounted(disposeEngine)

  return {
    sceneReady,
    cameraMode,
    lightingPreset,
    pointerLocked,
    presets,
    activePresetId,
    renderQuality,
    hotspotHintLabel,
    playerX,
    playerZ,
    playerYaw,
    currentZone,
    modelSlots,
    bakedLightmapState,
    activeGlbCount,
    mountScene,
    disposeEngine,
    switchCameraMode,
    toggleCameraMode,
    selectPreset,
    selectLighting,
    toggleRenderQuality,
    teleportToHotspot,
    engagePointerLock,
    loadSlotFile,
    loadHdriFile,
    updateSlotTransform,
    resetSlot,
    toggleBaked,
    updateBakedIntensity
  }
}
