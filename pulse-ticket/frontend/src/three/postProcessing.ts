import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { LightingPreset, RenderQuality } from './types'

/**
 * Cinema-grade post-processing pipeline with WebGL2 MSAA multisampled HDR target,
 * restrained UnrealBloomPass (for golden specular glints, lanterns & museum spotlights),
 * and ACESFilmic OutputPass, plus a zero-overhead Performance toggle.
 */
export class RenderPipeline {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly composer: EffectComposer
  private readonly renderTarget: THREE.WebGLRenderTarget
  private readonly bloomPass: UnrealBloomPass
  private quality: RenderQuality = 'cinema'

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number
  ) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera

    const isWebGL2 = renderer.capabilities.isWebGL2
    this.renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: isWebGL2 ? 4 : 0
    })

    this.composer = new EffectComposer(renderer, this.renderTarget)
    this.composer.setPixelRatio(renderer.getPixelRatio())
    this.composer.setSize(width, height)

    const renderPass = new RenderPass(scene, camera)
    this.composer.addPass(renderPass)

    // Restrained HDR bloom: only genuine high-intensity emissives & sharp specular glints (> 1.25) bloom softly
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.16, 0.38, 1.25)
    this.composer.addPass(this.bloomPass)

    const outputPass = new OutputPass()
    this.composer.addPass(outputPass)
  }

  public setQuality(quality: RenderQuality) {
    this.quality = quality
  }

  public getQuality(): RenderQuality {
    return this.quality
  }

  public tuneForLighting(preset: LightingPreset, isMuseumInterior = false) {
    if (preset === 'sunset') {
      this.bloomPass.strength = isMuseumInterior ? 0.24 : 0.20
      this.bloomPass.threshold = isMuseumInterior ? 1.12 : 1.16
      this.bloomPass.radius = 0.42
      this.renderer.toneMappingExposure = isMuseumInterior ? 1.04 : 0.98
    } else if (preset === 'morning') {
      this.bloomPass.strength = isMuseumInterior ? 0.18 : 0.14
      this.bloomPass.threshold = 1.24
      this.bloomPass.radius = 0.36
      this.renderer.toneMappingExposure = 0.96
    } else {
      this.bloomPass.strength = isMuseumInterior ? 0.18 : 0.12
      this.bloomPass.threshold = 1.28
      this.bloomPass.radius = 0.34
      this.renderer.toneMappingExposure = 0.94
    }
  }

  public resize(width: number, height: number) {
    this.renderer.setSize(width, height)
    this.composer.setSize(width, height)
    this.bloomPass.setSize(width, height)
  }

  public render() {
    if (this.quality === 'cinema') {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }
  }

  public dispose() {
    this.composer.dispose()
    this.renderTarget.dispose()
  }
}
