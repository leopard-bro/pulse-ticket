import * as THREE from 'three'
import type { BakedMaterialRecipe } from '../bakedLightmap'
import type { DisposableTracker } from '../shared/disposables'
import {
  createContactShadowTexture,
  createHammeredGoldPbr,
  createSoftGlowTexture,
  createWaterNormalTexture
} from '../textures/core'
import {
  createCourtyardBrickPbr,
  createDoorLatticePbr,
  createGlazedTilePbr,
  createHexiPaintingPbr,
  createMarblePbr,
  createPalaceWallPbr
} from '../textures/palace'

export function createPalaceMaterials(tracker: DisposableTracker) {
  const tilePbr = tracker.track(createGlazedTilePbr(1, 1))
  const wallPbr = tracker.track(createPalaceWallPbr(4, 2))
  const brickPbr = tracker.track(createCourtyardBrickPbr(44, 58))
  const marblePbr = tracker.track(createMarblePbr(5, 2))
  const hexiPbr = tracker.track(createHexiPaintingPbr(10, 1))
  const doorPbr = tracker.track(createDoorLatticePbr(7, 1))
  const goldPbr = tracker.track(createHammeredGoldPbr(2, 2))
  const waterNormalTex = tracker.track(createWaterNormalTexture(20, 3))
  const contactShadowTex = tracker.track(createContactShadowTexture())
  const glowSpriteTex = tracker.track(createSoftGlowTexture())

  const matRoof = tracker.track(
    new THREE.MeshPhysicalMaterial({
      map: tilePbr.map,
      normalMap: tilePbr.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: tilePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.14,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.45,
      side: THREE.DoubleSide
    })
  )
  const matGold = tracker.track(
    new THREE.MeshStandardMaterial({
      map: goldPbr.map,
      normalMap: goldPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: goldPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.9,
      envMapIntensity: 1.75
    })
  )
  const matCrimsonWall = tracker.track(
    new THREE.MeshStandardMaterial({
      map: wallPbr.map,
      normalMap: wallPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: wallPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.42
    })
  )
  const matPillar = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x9b2119,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.72,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.95
    })
  )
  const matMarble = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xe6dfd2,
      map: marblePbr.map,
      normalMap: marblePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: marblePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
      envMapIntensity: 0.65
    })
  )
  const matMarbleBright = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xddd5c6,
      normalMap: marblePbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.52,
      metalness: 0.04,
      envMapIntensity: 0.68
    })
  )
  const matImperialPath = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xcfc5b4,
      normalMap: marblePbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.68,
      metalness: 0.03,
      envMapIntensity: 0.55
    })
  )
  const matHexi = tracker.track(
    new THREE.MeshStandardMaterial({
      map: hexiPbr.map,
      normalMap: hexiPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: hexiPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.24,
      envMapIntensity: 1.0
    })
  )
  const matDoors = tracker.track(
    new THREE.MeshStandardMaterial({
      map: doorPbr.map,
      normalMap: doorPbr.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: doorPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      envMapIntensity: 0.65
    })
  )
  const matBronze = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x624e2f,
      normalMap: goldPbr.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.3,
      metalness: 0.86,
      envMapIntensity: 1.65
    })
  )
  const matWater = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b565c,
      normalMap: waterNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.0
    })
  )
  const matCypress = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x264428,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.35
    })
  )
  const matTrunk = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x4b382a,
      roughness: 0.92,
      envMapIntensity: 0.3
    })
  )
  const matGround = tracker.track(
    new THREE.MeshStandardMaterial({
      map: brickPbr.map,
      normalMap: brickPbr.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: brickPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.48
    })
  )
  const matDarkTrim = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x241d19,
      roughness: 0.65,
      metalness: 0.15,
      envMapIntensity: 0.5
    })
  )
  const matEaveShadow = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x1e130e,
      roughness: 0.92,
      metalness: 0.0
    })
  )
  const matContactShadow = tracker.track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })
  )

  return {
    waterNormalTex,
    glowSpriteTex,
    matRoof,
    matGold,
    matCrimsonWall,
    matPillar,
    matMarble,
    matMarbleBright,
    matImperialPath,
    matHexi,
    matDoors,
    matBronze,
    matWater,
    matCypress,
    matTrunk,
    matGround,
    matDarkTrim,
    matEaveShadow,
    matContactShadow
  }
}

export function createPalaceBakedMaterialMap(
  tracker: DisposableTracker
): Record<string, BakedMaterialRecipe> {
  const bakedBrickPbr = tracker.track(createCourtyardBrickPbr(2, 2))
  const bakedMarblePbr = tracker.track(createMarblePbr(1, 1))
  const bakedWallPbr = tracker.track(createPalaceWallPbr(1, 1))

  return {
    Mat_PalaceCourtyard: {
      color: 0xe6dfd4,
      map: bakedBrickPbr.map,
      normalMap: bakedBrickPbr.normalMap,
      normalScale: 0.9,
      roughnessMap: bakedBrickPbr.roughnessMap,
      metalness: 0.02,
      envMapIntensity: 0.28
    },
    Mat_ImperialPath: {
      color: 0xcbc0ae,
      map: bakedMarblePbr.map,
      normalMap: bakedMarblePbr.normalMap,
      normalScale: 0.65,
      roughnessMap: bakedMarblePbr.roughnessMap,
      metalness: 0.03,
      envMapIntensity: 0.34
    },
    Mat_HanbaiyuMarble: {
      color: 0xdcd4c6,
      map: bakedMarblePbr.map,
      normalMap: bakedMarblePbr.normalMap,
      normalScale: 0.85,
      roughnessMap: bakedMarblePbr.roughnessMap,
      metalness: 0.03,
      envMapIntensity: 0.38
    },
    Mat_HanbaiyuCarved: {
      color: 0xd8cfc0,
      normalMap: bakedMarblePbr.normalMap,
      normalScale: 0.55,
      roughness: 0.52,
      metalness: 0.04,
      envMapIntensity: 0.42
    },
    Mat_CrimsonBastion: {
      color: 0xe8dad4,
      map: bakedWallPbr.map,
      normalMap: bakedWallPbr.normalMap,
      normalScale: 0.85,
      roughnessMap: bakedWallPbr.roughnessMap,
      metalness: 0.02,
      envMapIntensity: 0.28
    }
  }
}
