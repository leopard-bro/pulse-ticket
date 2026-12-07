import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

export interface BakedMaterialRecipe {
  map?: THREE.Texture
  normalMap?: THREE.Texture
  normalScale?: number
  roughnessMap?: THREE.Texture
  color?: number
  roughness?: number
  metalness?: number
  clearcoat?: number
  clearcoatRoughness?: number
  envMapIntensity?: number
  emissive?: number
  emissiveIntensity?: number
  skipLightMap?: boolean
}

export interface BakedHallResult {
  group: THREE.Group
  lightMapTexture: THREE.Texture
  bakedMaterials: THREE.MeshStandardMaterial[]
  emissiveMaterials: THREE.MeshStandardMaterial[]
  setLightMapIntensity: (intensity: number) => void
  setLightMapEnabled: (enabled: boolean) => void
  dispose: () => void
}

/**
 * Loads a Blender Cycles dual-UV architectural GLB (`TEXCOORD_0` = tiling PBR UV1,
 * `TEXCOORD_1` = non-overlapping Cycles GI UV2) and binds the baked Lightmap texture
 * strictly to UV channel 1 (`lightMap.channel = 1`, `flipY = false`).
 */
export async function loadBakedLightmapHall(opts: {
  glbUrl: string
  lightMapUrl: string
  materialMap: Record<string, BakedMaterialRecipe>
  initialIntensity?: number
}): Promise<BakedHallResult> {
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath('/draco/gltf/')
  dracoLoader.setDecoderConfig({ type: 'wasm' })

  const gltfLoader = new GLTFLoader()
  gltfLoader.setDRACOLoader(dracoLoader)

  const texLoader = new THREE.TextureLoader()

  try {
    const [gltf, lightMapTexture] = await Promise.all([
      gltfLoader.loadAsync(opts.glbUrl),
      texLoader.loadAsync(opts.lightMapUrl)
    ])

    // Crucial glTF + Three.js r187 dual-UV Lightmap settings:
    // - flipY = false matches glTF UV origin
    // - colorSpace = SRGBColorSpace matches Blender 8-bit sRGB baked PNG/WebP
    // - channel = 1 samples TEXCOORD_1 (`uv1`) while PBR maps stay on channel 0 (`uv`)
    lightMapTexture.flipY = false
    lightMapTexture.colorSpace = THREE.SRGBColorSpace
    lightMapTexture.channel = 1
    lightMapTexture.anisotropy = 8
    lightMapTexture.needsUpdate = true

    const initialIntensity = opts.initialIntensity ?? 2.5
    const bakedMaterials: THREE.MeshStandardMaterial[] = []
    const emissiveMaterials: THREE.MeshStandardMaterial[] = []
    const createdDisposables: Array<{ dispose: () => void }> = []

    const group = new THREE.Group()
    group.name = 'BlenderCyclesBakedHall'
    group.add(gltf.scene)

    gltf.scene.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return

      // Static baked architecture relies on Cycles GI lightmap (zero real-time shadow cost!)
      mesh.castShadow = false
      mesh.receiveShadow = false

      const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      const matName = origMat?.name || ''
      const recipe = opts.materialMap[matName]
      const hasUv1 = Boolean(mesh.geometry.attributes.uv1)

      if (recipe) {
        const usePhysical = (recipe.clearcoat ?? 0) > 0
        const params: THREE.MeshPhysicalMaterialParameters = {
          color: recipe.color ?? 0xffffff,
          map: recipe.map ?? null,
          normalMap: recipe.normalMap ?? null,
          normalScale: recipe.normalScale ? new THREE.Vector2(recipe.normalScale, recipe.normalScale) : new THREE.Vector2(1, 1),
          roughnessMap: recipe.roughnessMap ?? null,
          roughness: recipe.roughnessMap ? 1.0 : (recipe.roughness ?? 0.55),
          metalness: recipe.metalness ?? 0.05,
          envMapIntensity: recipe.envMapIntensity ?? 0.75
        }
        if (recipe.emissive !== undefined) {
          params.emissive = new THREE.Color(recipe.emissive)
          params.emissiveIntensity = recipe.emissiveIntensity ?? 1.2
        }
        if (!recipe.skipLightMap && hasUv1) {
          params.lightMap = lightMapTexture
          params.lightMapIntensity = initialIntensity
        }
        if (usePhysical) {
          params.clearcoat = recipe.clearcoat
          params.clearcoatRoughness = recipe.clearcoatRoughness ?? 0.15
        }

        const nextMat = usePhysical
          ? new THREE.MeshPhysicalMaterial(params)
          : new THREE.MeshStandardMaterial(params)
        nextMat.name = `${matName}_BakedPBR`

        // Dispose replaced GLB placeholder material
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose())
        } else {
          mesh.material?.dispose()
        }

        mesh.material = nextMat
        createdDisposables.push(nextMat)
        if (!recipe.skipLightMap && hasUv1) {
          bakedMaterials.push(nextMat)
        }
        if (recipe.emissive !== undefined) {
          emissiveMaterials.push(nextMat)
        }
      } else if (origMat && 'lightMap' in origMat && hasUv1) {
        const std = origMat as THREE.MeshStandardMaterial
        std.lightMap = lightMapTexture
        std.lightMapIntensity = initialIntensity
        std.needsUpdate = true
        bakedMaterials.push(std)
      }
    })

    const setLightMapIntensity = (intensity: number) => {
      for (const m of bakedMaterials) {
        m.lightMapIntensity = intensity
      }
    }

    const setLightMapEnabled = (enabled: boolean) => {
      for (const m of bakedMaterials) {
        m.lightMap = enabled ? lightMapTexture : null
        m.needsUpdate = true
      }
    }

    const dispose = () => {
      gltf.scene.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (mesh.isMesh) {
          mesh.geometry?.dispose()
        }
      })
      for (const d of createdDisposables) {
        d.dispose()
      }
      lightMapTexture.dispose()
    }

    return {
      group,
      lightMapTexture,
      bakedMaterials,
      emissiveMaterials,
      setLightMapIntensity,
      setLightMapEnabled,
      dispose
    }
  } finally {
    dracoLoader.dispose()
  }
}
