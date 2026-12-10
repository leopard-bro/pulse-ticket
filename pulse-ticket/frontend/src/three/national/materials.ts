import * as THREE from 'three'
import type { DisposableTracker } from '../shared/disposables'
import {
  createContactShadowTexture,
  createHammeredGoldPbr,
  createSoftGlowTexture
} from '../textures/core'
import { createMarblePbr } from '../textures/palace'
import { createSandstoneFacadePbr } from '../textures/sanxingdui'

/**
 * Generates a refined crimson-and-gold museum gallery plaque texture for National Museum exhibits.
 */
export function createNationalSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 300
  const ctx = canvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 1024, 300)
  grad.addColorStop(0, '#5a1412')
  grad.addColorStop(0.5, '#6e1a17')
  grad.addColorStop(1, '#49100e')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 300)

  ctx.strokeStyle = '#dfba5c'
  ctx.lineWidth = 10
  ctx.strokeRect(12, 12, 1000, 276)
  ctx.strokeStyle = 'rgba(223, 186, 92, 0.48)'
  ctx.lineWidth = 3
  ctx.strokeRect(28, 28, 968, 244)

  ctx.fillStyle = '#fae19c'
  ctx.font = 'bold 82px "Microsoft YaHei", "Songti SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 512, 124)

  ctx.fillStyle = '#e7d0a3'
  ctx.font = '500 34px "Microsoft YaHei", sans-serif'
  ctx.fillText(subtitle, 512, 214)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function createNationalMaterials(tracker: DisposableTracker) {
  const marbleFloorPbr = tracker.track(createMarblePbr(20, 20))
  const marbleTrimPbr = tracker.track(createMarblePbr(4, 4))
  const granitePbr = tracker.track(createSandstoneFacadePbr(8, 3))
  const goldPbr = tracker.track(createHammeredGoldPbr(2, 2))
  const contactShadowTex = tracker.track(createContactShadowTexture())
  const glowSpriteTex = tracker.track(createSoftGlowTexture())

  const matGrandFloor = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6dfd3,
      map: marbleFloorPbr.map,
      normalMap: marbleFloorPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: marbleFloorPbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.04,
      clearcoat: 0.48,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.05
    })
  )

  const matWarmGranite = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xd4c3a8,
      map: granitePbr.map,
      normalMap: granitePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: granitePbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.03,
      envMapIntensity: 0.45
    })
  )

  const matPlazaStone = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xc8bfb0,
      normalMap: granitePbr.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.4
    })
  )

  const matWhiteMarble = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xeee9df,
      map: marbleTrimPbr.map,
      normalMap: marbleTrimPbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.42,
      metalness: 0.03,
      envMapIntensity: 0.72
    })
  )

  const matCrimsonHall = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x6b1815,
      roughness: 0.38,
      metalness: 0.06,
      clearcoat: 0.42,
      clearcoatRoughness: 0.26,
      envMapIntensity: 0.8
    })
  )

  const matDarkPedestal = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2a1a18,
      roughness: 0.26,
      metalness: 0.22,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.2
    })
  )

  const matImperialGold = tracker.track(
    new THREE.MeshStandardMaterial({
      map: goldPbr.map,
      normalMap: goldPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: goldPbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.92,
      envMapIntensity: 1.75
    })
  )

  const matBronzeTrim = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x3b3124,
      roughness: 0.34,
      metalness: 0.84,
      envMapIntensity: 1.45
    })
  )

  const matFallbackBronze = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x3f574b,
      roughness: 0.4,
      metalness: 0.74,
      envMapIntensity: 1.35
    })
  )

  const matGlass = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdff4f8,
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.2,
      envMapIntensity: 1.65,
      depthWrite: false
    })
  )

  const matSkylight = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff5df,
      roughness: 0.18,
      metalness: 0.04,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )

  const matWarmGlow = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: new THREE.Color(0xf6b94c),
      emissiveIntensity: 1.0,
      roughness: 0.2
    })
  )

  const matCypress = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x2d4b32,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.35
    })
  )

  const matTrunk = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x4b392b,
      roughness: 0.92
    })
  )

  const matContactShadow = tracker.track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })
  )

  return {
    glowSpriteTex,
    matGrandFloor,
    matWarmGranite,
    matPlazaStone,
    matWhiteMarble,
    matCrimsonHall,
    matDarkPedestal,
    matImperialGold,
    matBronzeTrim,
    matFallbackBronze,
    matGlass,
    matSkylight,
    matWarmGlow,
    matCypress,
    matTrunk,
    matContactShadow
  }
}
