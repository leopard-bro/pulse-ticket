import type * as THREE from 'three'
import type { VirtualTourHotspotVO } from '@/types/api'

export type CameraMode = 'first-person' | 'panoramic'

export type LightingPreset = 'morning' | 'noon' | 'sunset'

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

export interface VirtualSceneHandle {
  scene: THREE.Scene
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  spawnPoint: { x: number; z: number; yaw: number; pitch: number }
  colliders: ColliderBox[]
  presets: CameraPreset[]
  hotspots: HotspotRuntime[]
  zones: ZoneLabel[]
  getGroundHeight: (x: number, z: number) => number
  getZoneName: (x: number, z: number) => string
  applyLighting: (preset: LightingPreset) => void
  loadCustomGlb: (url: string) => Promise<boolean>
  update: (delta: number, elapsed: number) => void
  dispose: () => void
}

export type SceneBuilderFactory = (hotspots: VirtualTourHotspotVO[]) => VirtualSceneHandle
