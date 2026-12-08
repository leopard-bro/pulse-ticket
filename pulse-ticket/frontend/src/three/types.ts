import type * as THREE from 'three'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'

export type CameraMode = 'first-person' | 'panoramic'

export type LightingPreset = 'morning' | 'noon' | 'sunset'

export type RenderQuality = 'cinema' | 'performance'

export interface Vec3Tuple {
  x: number
  y: number
  z: number
}

export interface CameraPreset {
  id: string
  label: string
  position: Vec3Tuple
  target: Vec3Tuple
}

export interface ColliderBox {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  /**
   * Collides when the player's foot elevation is below maxY.
   */
  maxY: number
  label?: string
}

export interface HotspotRuntime {
  data: VirtualTourHotspotVO
  hitMesh: THREE.Mesh
  group: THREE.Group
  baseY: number
}

export interface ZoneLabel {
  id: string
  name: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface SceneMetadata {
  isInteriorMuseum: boolean
  hotspotHintLabel: string
  defaultZoneName: string
}

export interface ModelSlotSpec {
  id: string
  label: string
  category: 'relic' | 'landmark' | 'prop'
  defaultPath: string
  anchor: Vec3Tuple
  targetHeight: number
  maxFootprint?: number
  rotationY?: number
  recommendedSource: string
  promptHint: string
}

export interface ModelSlotTransform {
  scaleMultiplier: number
  rotationDeg: number
  offsetY: number
}

export type ModelSlotStatus = 'procedural' | 'loading' | 'glb' | 'error'

export interface ModelSlotSnapshot {
  spec: ModelSlotSpec
  status: ModelSlotStatus
  sourceLabel: string
  errorMessage?: string
  transform: ModelSlotTransform
}

export interface ModelSlotController {
  getSnapshots: () => ModelSlotSnapshot[]
  onChange: (listener: (snapshots: ModelSlotSnapshot[]) => void) => () => void
  loadFromManifest: (sceneCode: string) => Promise<void>
  loadUrlIntoSlot: (slotId: string, url: string, sourceLabel?: string) => Promise<boolean>
  loadLocalFileIntoSlot: (slotId: string, file: File) => Promise<boolean>
  updateSlotTransform: (slotId: string, patch: Partial<ModelSlotTransform>) => void
  resetSlotToProcedural: (slotId: string) => void
  dispose: () => void
}

export interface BakedLightmapState {
  supported: boolean
  ready: boolean
  enabled: boolean
  intensity: number
  label: string
}

export interface BakedLightmapController {
  getState: () => BakedLightmapState
  onChange: (listener: (state: BakedLightmapState) => void) => () => void
  setEnabled: (enabled: boolean) => void
  setIntensity: (intensity: number) => void
}

export interface SceneBuildContext {
  renderer: THREE.WebGLRenderer
}

export interface VirtualSceneHandle {
  scene: THREE.Scene
  meta: SceneMetadata
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  spawnPoint: { x: number; z: number; yaw: number; pitch: number }
  colliders: ColliderBox[]
  presets: CameraPreset[]
  hotspots: HotspotRuntime[]
  zones: ZoneLabel[]
  slotController?: ModelSlotController
  bakedLightmap?: BakedLightmapController
  /** Resolves once initial Cycles baked hall & manifest GLB models have finished loading. */
  whenReady?: Promise<void>
  getGroundHeight: (x: number, z: number) => number
  getZoneName: (x: number, z: number) => string
  applyLighting: (preset: LightingPreset) => void
  loadCustomGlb: (url: string) => Promise<boolean>
  loadCustomHdri?: (url: string) => Promise<boolean>
  update: (delta: number, elapsed: number) => void
  dispose: () => void
}

export type SceneBuilderFactory = (
  hotspots: VirtualTourHotspotVO[],
  context?: SceneBuildContext
) => VirtualSceneHandle
