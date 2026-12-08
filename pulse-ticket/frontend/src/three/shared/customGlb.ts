import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/**
 * Creates a reusable whole-scene external GLB override loader that auto-normalizes
 * scale and floor alignment while falling back safely to the procedural scene on failure.
 */
export function createCustomGlbLoader(opts: {
  customContainer: THREE.Group
  proceduralRoot: THREE.Group
  targetSpan: number
  offsetZ?: number
  logLabel: string
}) {
  return async (url: string): Promise<boolean> => {
    if (!url || !url.trim()) return false
    const loader = new GLTFLoader()
    try {
      const gltf = await loader.loadAsync(url.trim())
      while (opts.customContainer.children.length > 0) {
        opts.customContainer.remove(opts.customContainer.children[0])
      }
      const root = gltf.scene
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const maxDim = Math.max(size.x, size.y, size.z, 1)
      root.scale.setScalar(opts.targetSpan / maxDim)
      box.setFromObject(root)
      const center = box.getCenter(new THREE.Vector3())
      root.position.set(-center.x, -box.min.y, -center.z + (opts.offsetZ ?? 0))
      opts.customContainer.add(root)
      opts.proceduralRoot.visible = false
      return true
    } catch (err) {
      console.warn(`[VirtualTour] Failed to load custom ${opts.logLabel} GLB, keeping procedural scene:`, err)
      opts.proceduralRoot.visible = true
      return false
    }
  }
}
