import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import type { LightingPreset } from './types'

export type EnvironmentMode = 'outdoor-sky' | 'museum-hybrid'

export interface SkyLightingSample {
  sunDirection: THREE.Vector3
  sunColorHex: number
  fogColorHex: number
  fogDensity: number
  environmentIntensity: number
}

/**
 * Patches Three.js physical Sky shader with a calibrated `uSkyExposure` uniform so its raw
 * physical radiance integrates cleanly with linear HDR Bloom (preventing daytime sky white-out)
 * while retaining authentic Rayleigh/Mie atmospheric gradients and volumetric clouds.
 */
function configureCalibratedSky(sky: Sky): THREE.IUniform<number> {
  const exposureUniform: THREE.IUniform<number> = { value: 0.24 }
  sky.material.uniforms.uSkyExposure = exposureUniform
  sky.material.fragmentShader =
    'uniform float uSkyExposure;\n' +
    sky.material.fragmentShader.replace(
      'gl_FragColor = vec4( texColor, 1.0 );',
      'gl_FragColor = vec4( clamp( texColor * uSkyExposure, vec3(0.0), vec3(1.15) ), 1.0 );'
    )
  sky.material.needsUpdate = true
  return exposureUniform
}

/**
 * Physical atmospheric Sky + GPU PMREM Image-Based Lighting (IBL) rig.
 * - Uses Three.js Preetham atmospheric Sky shader with soft volumetric clouds.
 * - Bakes physically balanced HDR environment maps via PMREMGenerator so bronze, gold,
 *   glazed tiles, marble, glass, and water catch crisp reflections without overexposing.
 * - Supports hot-loading external Poly Haven `.hdr` files via `loadCustomHdri`.
 */
export class EnvironmentRig {
  private readonly scene: THREE.Scene
  private readonly renderer: THREE.WebGLRenderer | null
  private readonly mode: EnvironmentMode
  private readonly sky: Sky
  private readonly skyExposureUniform: THREE.IUniform<number>
  private readonly pmrem: THREE.PMREMGenerator | null
  private currentEnvTarget: THREE.WebGLRenderTarget | null = null
  private customHdriActive = false

  // Reusable offscreen scene for baking museum gallery studio+sky IBL
  private readonly studioEnvScene: THREE.Scene
  private readonly studioPanels: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = []
  private readonly studioCeilingMat: THREE.MeshBasicMaterial
  private readonly studioFloorMat: THREE.MeshBasicMaterial

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer | null, mode: EnvironmentMode) {
    this.scene = scene
    this.renderer = renderer
    this.mode = mode

    this.sky = new Sky()
    this.sky.scale.setScalar(900)
    this.sky.material.depthWrite = false
    this.skyExposureUniform = configureCalibratedSky(this.sky)
    this.scene.add(this.sky)

    this.pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null
    this.pmrem?.compileEquirectangularShader()

    // Lightweight virtual museum gallery light-box for rich bronze, gold & glass specular reflections
    this.studioEnvScene = new THREE.Scene()
    this.studioEnvScene.background = new THREE.Color(0x131d24)

    this.studioCeilingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.18, 1.05) })
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), this.studioCeilingMat)
    ceiling.position.set(0, 7.5, 0)
    ceiling.rotation.x = Math.PI / 2
    this.studioEnvScene.add(ceiling)

    this.studioFloorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.2, 0.18) })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), this.studioFloorMat)
    floor.position.set(0, -6, 0)
    floor.rotation.x = -Math.PI / 2
    this.studioEnvScene.add(floor)

    const panelConfigs: Array<{ pos: [number, number, number]; rot: [number, number, number]; size: [number, number]; color: [number, number, number] }> = [
      { pos: [0, 4.5, 8], rot: [0, Math.PI, 0], size: [10, 3.0], color: [1.65, 1.32, 0.85] },
      { pos: [8.5, 2.5, 0], rot: [0, -Math.PI / 2, 0], size: [12, 3.2], color: [0.75, 1.25, 1.18] },
      { pos: [-8.5, 2.5, 0], rot: [0, Math.PI / 2, 0], size: [12, 3.2], color: [1.25, 1.05, 0.78] },
      { pos: [0, 3.0, -8.5], rot: [0, 0, 0], size: [11, 2.6], color: [1.45, 1.18, 0.72] }
    ]

    for (const cfg of panelConfigs) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(cfg.color[0], cfg.color[1], cfg.color[2]),
        side: THREE.DoubleSide
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.size[0], cfg.size[1]), mat)
      mesh.position.set(...cfg.pos)
      mesh.rotation.set(...cfg.rot)
      this.studioEnvScene.add(mesh)
      this.studioPanels.push({ mesh, mat })
    }
  }

  public applyPreset(preset: LightingPreset): SkyLightingSample {
    const uniforms = this.sky.material.uniforms
    let elevationDeg = 46
    let azimuthDeg = 38
    let turbidity = 2.6
    let rayleigh = 1.65
    let mieCoefficient = 0.004
    let mieDirectionalG = 0.8
    let skyExposure = 0.22
    let cloudCoverage = 0.36
    let sunColorHex = 0xfff4de
    let fogColorHex = 0xcad9e6
    let fogDensity = 0.0014
    let environmentIntensity = this.mode === 'outdoor-sky' ? 0.58 : 0.62

    if (preset === 'morning') {
      elevationDeg = 18
      azimuthDeg = 58
      turbidity = 4.6
      rayleigh = 2.2
      mieCoefficient = 0.0055
      mieDirectionalG = 0.85
      skyExposure = 0.27
      cloudCoverage = 0.42
      sunColorHex = 0xffd79e
      fogColorHex = 0xdccbb5
      fogDensity = 0.0019
      environmentIntensity = this.mode === 'outdoor-sky' ? 0.54 : 0.58
    } else if (preset === 'sunset') {
      elevationDeg = 6.5
      azimuthDeg = -68
      turbidity = 8.4
      rayleigh = 3.2
      mieCoefficient = 0.0075
      mieDirectionalG = 0.89
      skyExposure = 0.36
      cloudCoverage = 0.48
      sunColorHex = 0xff9248
      fogColorHex = this.mode === 'museum-hybrid' ? 0x433540 : 0x9c5e4b
      fogDensity = this.mode === 'museum-hybrid' ? 0.0018 : 0.0022
      environmentIntensity = this.mode === 'outdoor-sky' ? 0.52 : 0.68
    }

    const phi = THREE.MathUtils.degToRad(90 - elevationDeg)
    const theta = THREE.MathUtils.degToRad(azimuthDeg)
    const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, phi, theta)

    uniforms.turbidity.value = turbidity
    uniforms.rayleigh.value = rayleigh
    uniforms.mieCoefficient.value = mieCoefficient
    uniforms.mieDirectionalG.value = mieDirectionalG
    uniforms.sunPosition.value.copy(sunDirection)
    this.skyExposureUniform.value = skyExposure

    if (uniforms.showSunDisc) {
      uniforms.showSunDisc.value = preset === 'sunset'
    }
    if (uniforms.cloudCoverage) {
      uniforms.cloudCoverage.value = cloudCoverage
    }
    if (uniforms.cloudDensity) {
      uniforms.cloudDensity.value = 0.42
    }
    if (uniforms.cloudElevation) {
      uniforms.cloudElevation.value = 0.55
    }

    if (!this.customHdriActive) {
      this.bakeEnvironment(preset, sunDirection, skyExposure)
    }

    this.scene.environmentIntensity = environmentIntensity

    return {
      sunDirection,
      sunColorHex,
      fogColorHex,
      fogDensity,
      environmentIntensity
    }
  }

  public update(elapsed: number) {
    if (this.sky.material.uniforms.time) {
      this.sky.material.uniforms.time.value = elapsed * 0.25
    }
  }

  private bakeEnvironment(preset: LightingPreset, sunDirection: THREE.Vector3, skyExposure: number) {
    if (!this.pmrem || !this.renderer) return

    const prevTarget = this.currentEnvTarget

    if (this.mode === 'outdoor-sky') {
      const envScene = new THREE.Scene()
      const envSky = new Sky()
      envSky.scale.setScalar(200)
      const envExp = configureCalibratedSky(envSky)
      envExp.value = skyExposure * 0.95
      envSky.material.uniforms.turbidity.value = this.sky.material.uniforms.turbidity.value
      envSky.material.uniforms.rayleigh.value = this.sky.material.uniforms.rayleigh.value
      envSky.material.uniforms.mieCoefficient.value = this.sky.material.uniforms.mieCoefficient.value
      envSky.material.uniforms.mieDirectionalG.value = this.sky.material.uniforms.mieDirectionalG.value
      envSky.material.uniforms.sunPosition.value.copy(sunDirection)
      if (envSky.material.uniforms.showSunDisc) {
        envSky.material.uniforms.showSunDisc.value = false
      }
      envScene.add(envSky)

      // Subtle warm courtyard ground bounce hemisphere in IBL so metallic undersides look grounded
      const bounceMat = new THREE.MeshBasicMaterial({
        color: preset === 'sunset' ? 0x4d342a : 0x7b6f5e,
        side: THREE.DoubleSide
      })
      const bounceGround = new THREE.Mesh(new THREE.CircleGeometry(120, 24), bounceMat)
      bounceGround.rotation.x = -Math.PI / 2
      bounceGround.position.y = -4
      envScene.add(bounceGround)

      this.currentEnvTarget = this.pmrem.fromScene(envScene, 0.04)
      this.scene.environment = this.currentEnvTarget.texture

      envSky.geometry.dispose()
      envSky.material.dispose()
      bounceGround.geometry.dispose()
      bounceMat.dispose()
    } else {
      // Museum hybrid IBL: calibrated studio lightboxes tuned by time of day
      if (preset === 'sunset') {
        this.studioEnvScene.background = new THREE.Color(0x0f151f)
        this.studioCeilingMat.color.setRGB(0.85, 0.82, 0.98)
        this.studioPanels[0].mat.color.setRGB(2.2, 1.4, 0.68)
        this.studioPanels[1].mat.color.setRGB(0.65, 1.55, 1.35)
        this.studioPanels[2].mat.color.setRGB(1.75, 1.15, 0.65)
        this.studioPanels[3].mat.color.setRGB(2.0, 1.35, 0.7)
      } else if (preset === 'morning') {
        this.studioEnvScene.background = new THREE.Color(0x1f2b34)
        this.studioCeilingMat.color.setRGB(1.45, 1.38, 1.2)
        this.studioPanels[0].mat.color.setRGB(1.8, 1.45, 0.98)
        this.studioPanels[1].mat.color.setRGB(0.95, 1.3, 1.35)
        this.studioPanels[2].mat.color.setRGB(1.5, 1.25, 0.95)
        this.studioPanels[3].mat.color.setRGB(1.6, 1.3, 0.95)
      } else {
        this.studioEnvScene.background = new THREE.Color(0x1d2930)
        this.studioCeilingMat.color.setRGB(1.55, 1.55, 1.5)
        this.studioPanels[0].mat.color.setRGB(1.75, 1.55, 1.25)
        this.studioPanels[1].mat.color.setRGB(1.0, 1.45, 1.42)
        this.studioPanels[2].mat.color.setRGB(1.45, 1.38, 1.18)
        this.studioPanels[3].mat.color.setRGB(1.65, 1.42, 1.12)
      }

      this.currentEnvTarget = this.pmrem.fromScene(this.studioEnvScene, 0.04)
      this.scene.environment = this.currentEnvTarget.texture
    }

    prevTarget?.dispose()
  }

  /**
   * Optional hot-swap with a real Poly Haven `.hdr` equirectangular environment map.
   */
  public async loadCustomHdri(url: string): Promise<boolean> {
    if (!this.pmrem || !url) return false
    try {
      const loader = new HDRLoader()
      const hdrTex = await loader.loadAsync(url)
      hdrTex.mapping = THREE.EquirectangularReflectionMapping
      const envRT = this.pmrem.fromEquirectangular(hdrTex)
      hdrTex.dispose()

      this.currentEnvTarget?.dispose()
      this.currentEnvTarget = envRT
      this.scene.environment = envRT.texture
      this.scene.environmentIntensity = 0.85
      this.customHdriActive = true
      return true
    } catch (err) {
      console.warn('[EnvironmentRig] Failed to load custom HDRI:', err)
      return false
    }
  }

  public dispose() {
    this.currentEnvTarget?.dispose()
    this.currentEnvTarget = null
    this.pmrem?.dispose()
    this.sky.geometry.dispose()
    this.sky.material.dispose()
    this.studioCeilingMat.dispose()
    this.studioFloorMat.dispose()
    for (const p of this.studioPanels) {
      p.mesh.geometry.dispose()
      p.mat.dispose()
    }
  }
}
