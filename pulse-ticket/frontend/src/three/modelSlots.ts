import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import type {
  ModelSlotController,
  ModelSlotSnapshot,
  ModelSlotSpec,
  ModelSlotStatus,
  ModelSlotTransform
} from './types'

interface ManifestSlotEntry {
  url: string
  enabled?: boolean
  label?: string
  scaleMultiplier?: number
  rotationDeg?: number
  offsetY?: number
}

interface ModelsManifest {
  version?: number
  scenes?: Record<string, Record<string, ManifestSlotEntry>>
}

interface InternalSlot {
  spec: ModelSlotSpec
  parent: THREE.Object3D
  fallbackObject: THREE.Object3D
  glbMount: THREE.Group
  loadedRoot: THREE.Object3D | null
  baseScale: number
  baseCenter: THREE.Vector3
  baseMinY: number
  status: ModelSlotStatus
  sourceLabel: string
  errorMessage?: string
  transform: ModelSlotTransform
  blobUrl?: string
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry?.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of materials) {
      if (!mat) continue
      const std = mat as THREE.MeshStandardMaterial
      std.map?.dispose()
      std.normalMap?.dispose()
      std.roughnessMap?.dispose()
      std.metalnessMap?.dispose()
      std.aoMap?.dispose()
      std.emissiveMap?.dispose()
      mat.dispose()
    }
  })
}

/**
 * Reusable GLB + Draco Auto-Aligned Model Slot Manager.
 * - Zero Blender required: automatically measures any loaded `.glb` via `THREE.Box3`,
 *   scales it to fit the exhibit pedestal/landmark footprint, centers X/Z, and snaps feet to `anchor.y`.
 * - Uses local offline Draco decoder (`/draco/gltf/`) so compressed Sketchfab / Tripo / Meshy / Hunyuan3D models work offline.
 * - Supports both persistent `/models/manifest.json` auto-loading (zero 404 console spam)
 *   and instant local `.glb` file preview right inside the browser!
 */
export class ModelSlotManager implements ModelSlotController {
  private readonly slots = new Map<string, InternalSlot>()
  private readonly listeners = new Set<(snapshots: ModelSlotSnapshot[]) => void>()
  private readonly gltfLoader: GLTFLoader
  private readonly dracoLoader: DRACOLoader

  constructor() {
    this.dracoLoader = new DRACOLoader()
    this.dracoLoader.setDecoderPath('/draco/gltf/')
    this.dracoLoader.setDecoderConfig({ type: 'wasm' })

    this.gltfLoader = new GLTFLoader()
    this.gltfLoader.setDRACOLoader(this.dracoLoader)
  }

  public registerSlot(spec: ModelSlotSpec, parent: THREE.Object3D, fallbackObject: THREE.Object3D) {
    const glbMount = new THREE.Group()
    glbMount.name = `GlbSlot_${spec.id}`
    glbMount.position.set(spec.anchor.x, spec.anchor.y, spec.anchor.z)
    glbMount.rotation.y = spec.rotationY ?? 0
    parent.add(glbMount)

    this.slots.set(spec.id, {
      spec,
      parent,
      fallbackObject,
      glbMount,
      loadedRoot: null,
      baseScale: 1,
      baseCenter: new THREE.Vector3(),
      baseMinY: 0,
      status: 'procedural',
      sourceLabel: '内置程序化精修',
      transform: {
        scaleMultiplier: 1,
        rotationDeg: 0,
        offsetY: 0
      }
    })
  }

  public getSnapshots(): ModelSlotSnapshot[] {
    return Array.from(this.slots.values()).map((slot) => ({
      spec: slot.spec,
      status: slot.status,
      sourceLabel: slot.sourceLabel,
      errorMessage: slot.errorMessage,
      transform: { ...slot.transform }
    }))
  }

  public onChange(listener: (snapshots: ModelSlotSnapshot[]) => void): () => void {
    this.listeners.add(listener)
    listener(this.getSnapshots())
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emitChange() {
    const snap = this.getSnapshots()
    for (const fn of this.listeners) {
      fn(snap)
    }
  }

  /**
   * Reads `/models/manifest.json` (which always exists, preventing 404 noise)
   * and mounts any enabled high-detail `.glb` models configured for `sceneCode`.
   */
  public async loadFromManifest(sceneCode: string): Promise<void> {
    try {
      const resp = await fetch('/models/manifest.json', { cache: 'no-cache' })
      if (!resp.ok) return
      const contentType = resp.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) return

      const manifest = (await resp.json()) as ModelsManifest
      const sceneEntries = manifest.scenes?.[sceneCode.toUpperCase()]
      if (!sceneEntries) return

      const tasks: Promise<unknown>[] = []
      for (const [slotId, entry] of Object.entries(sceneEntries)) {
        if (!entry || !entry.enabled || !entry.url) continue
        if (!this.slots.has(slotId)) continue
        tasks.push(
          this.loadUrlIntoSlot(slotId, entry.url, entry.label || entry.url.split('/').pop() || 'GLB 模型').then((ok) => {
            if (ok) {
              this.updateSlotTransform(slotId, {
                scaleMultiplier: entry.scaleMultiplier ?? 1,
                rotationDeg: entry.rotationDeg ?? 0,
                offsetY: entry.offsetY ?? 0
              })
            }
          })
        )
      }
      await Promise.allSettled(tasks)
    } catch {
      // Manifest is optional; silently keep built-in procedural meshes
    }
  }

  public async loadLocalFileIntoSlot(slotId: string, file: File): Promise<boolean> {
    const slot = this.slots.get(slotId)
    if (!slot) return false

    const blobUrl = URL.createObjectURL(file)
    const ok = await this.loadUrlIntoSlot(slotId, blobUrl, file.name)
    if (ok) {
      if (slot.blobUrl) URL.revokeObjectURL(slot.blobUrl)
      slot.blobUrl = blobUrl
    } else {
      URL.revokeObjectURL(blobUrl)
    }
    return ok
  }

  public async loadUrlIntoSlot(slotId: string, url: string, sourceLabel?: string): Promise<boolean> {
    const slot = this.slots.get(slotId)
    if (!slot || !url.trim()) return false

    slot.status = 'loading'
    slot.errorMessage = undefined
    this.emitChange()

    try {
      const gltf = await this.gltfLoader.loadAsync(url.trim())
      const root = gltf.scene

      // Configure high-fidelity shadows & PBR environment response on every mesh
      root.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.castShadow = true
        mesh.receiveShadow = true
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mat of materials) {
          if (!mat) continue
          const std = mat as THREE.MeshStandardMaterial
          if ('envMapIntensity' in std && (std.envMapIntensity === undefined || std.envMapIntensity === 1)) {
            std.envMapIntensity = 1.25
          }
        }
      })

      // Clear any previous GLB mounted in this slot
      if (slot.loadedRoot) {
        slot.glbMount.remove(slot.loadedRoot)
        disposeObject3D(slot.loadedRoot)
        slot.loadedRoot = null
      }

      // Compute raw bounding box for automatic height + footprint normalization
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())

      const heightScale = size.y > 0.001 ? slot.spec.targetHeight / size.y : 1
      let finalScale = heightScale
      if (slot.spec.maxFootprint) {
        const horiz = Math.max(size.x, size.z, 0.001)
        finalScale = Math.min(finalScale, slot.spec.maxFootprint / horiz)
      }

      slot.loadedRoot = root
      slot.baseScale = finalScale
      slot.baseCenter.copy(center)
      slot.baseMinY = box.min.y
      slot.transform = { scaleMultiplier: 1, rotationDeg: 0, offsetY: 0 }

      slot.glbMount.add(root)
      this.applyTransform(slot)

      slot.fallbackObject.visible = false
      slot.status = 'glb'
      slot.sourceLabel = sourceLabel || url.split('/').pop() || '高精 GLB'
      this.emitChange()
      return true
    } catch (err) {
      slot.status = slot.loadedRoot ? 'glb' : 'error'
      slot.errorMessage = err instanceof Error ? err.message : '无法解析该 GLB 文件，请确认格式正确'
      this.emitChange()
      return false
    }
  }

  public updateSlotTransform(slotId: string, patch: Partial<ModelSlotTransform>) {
    const slot = this.slots.get(slotId)
    if (!slot) return
    slot.transform = {
      ...slot.transform,
      ...patch
    }
    this.applyTransform(slot)
    this.emitChange()
  }

  private applyTransform(slot: InternalSlot) {
    if (!slot.loadedRoot) return
    const s = slot.baseScale * slot.transform.scaleMultiplier
    slot.loadedRoot.scale.setScalar(s)
    // Center X/Z at 0 and snap bottom (baseMinY) cleanly onto anchor Y + user offsetY
    slot.loadedRoot.position.set(
      -slot.baseCenter.x * s,
      -slot.baseMinY * s + slot.transform.offsetY,
      -slot.baseCenter.z * s
    )
    slot.glbMount.rotation.y = (slot.spec.rotationY ?? 0) + THREE.MathUtils.degToRad(slot.transform.rotationDeg)
  }

  public resetSlotToProcedural(slotId: string) {
    const slot = this.slots.get(slotId)
    if (!slot) return
    if (slot.loadedRoot) {
      slot.glbMount.remove(slot.loadedRoot)
      disposeObject3D(slot.loadedRoot)
      slot.loadedRoot = null
    }
    if (slot.blobUrl) {
      URL.revokeObjectURL(slot.blobUrl)
      slot.blobUrl = undefined
    }
    slot.fallbackObject.visible = true
    slot.status = 'procedural'
    slot.sourceLabel = '内置程序化精修'
    slot.errorMessage = undefined
    slot.transform = { scaleMultiplier: 1, rotationDeg: 0, offsetY: 0 }
    this.emitChange()
  }

  public dispose() {
    for (const slot of this.slots.values()) {
      if (slot.loadedRoot) {
        slot.glbMount.remove(slot.loadedRoot)
        disposeObject3D(slot.loadedRoot)
        slot.loadedRoot = null
      }
      if (slot.blobUrl) {
        URL.revokeObjectURL(slot.blobUrl)
        slot.blobUrl = undefined
      }
    }
    this.slots.clear()
    this.listeners.clear()
    this.dracoLoader.dispose()
  }
}
