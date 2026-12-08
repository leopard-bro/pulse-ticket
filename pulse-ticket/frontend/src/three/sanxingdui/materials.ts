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
  createBronzePatinaPbr,
  createExcavationSoilPbr,
  createMuseumTerrazzoPbr,
  createSandstoneFacadePbr
} from '../textures/sanxingdui'

export function createSanxingduiMaterials(tracker: DisposableTracker) {
  const patinaPbr = tracker.track(createBronzePatinaPbr(3, 3))
  const goldPbr = tracker.track(createHammeredGoldPbr(2, 2))
  const sandstonePbr = tracker.track(createSandstoneFacadePbr(6, 3))
  const terrazzoPbr = tracker.track(createMuseumTerrazzoPbr(20, 20))
  const soilPbr = tracker.track(createExcavationSoilPbr(6, 2))
  const waterNormalTex = tracker.track(createWaterNormalTexture(10, 6))
  const contactShadowTex = tracker.track(createContactShadowTexture())
  const glowSpriteTex = tracker.track(createSoftGlowTexture())

  const matBronzePatina = tracker.track(
    new THREE.MeshStandardMaterial({
      map: patinaPbr.map,
      normalMap: patinaPbr.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: patinaPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.78,
      envMapIntensity: 1.55
    })
  )
  const matAntiqueBronze = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x52442e,
      normalMap: patinaPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.32,
      metalness: 0.84,
      envMapIntensity: 1.65
    })
  )
  const matDarkBronzeTrim = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x2a231c,
      roughness: 0.34,
      metalness: 0.8,
      envMapIntensity: 1.35
    })
  )
  const matGoldRelic = tracker.track(
    new THREE.MeshStandardMaterial({
      map: goldPbr.map,
      normalMap: goldPbr.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: goldPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.94,
      emissive: new THREE.Color(0x523604),
      emissiveIntensity: 0.22,
      envMapIntensity: 1.85
    })
  )
  const matSandstone = tracker.track(
    new THREE.MeshStandardMaterial({
      map: sandstonePbr.map,
      normalMap: sandstonePbr.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: sandstonePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.5
    })
  )
  const matTerrazzo = tracker.track(
    new THREE.MeshStandardMaterial({
      map: terrazzoPbr.map,
      normalMap: terrazzoPbr.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: terrazzoPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.24,
      envMapIntensity: 1.35
    })
  )
  const matObsidian = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x161b23,
      roughness: 0.22,
      metalness: 0.26,
      clearcoat: 0.5,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.3
    })
  )
  const matPlazaStone = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xc2b9a9,
      normalMap: sandstonePbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.45
    })
  )
  const matGlass = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xa6e4ea,
      roughness: 0.05,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.22,
      envMapIntensity: 1.75,
      side: THREE.DoubleSide
    })
  )
  const matSkylightGlass = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb2e4ea,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.16,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide
    })
  )
  const matWater = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x185157,
      normalMap: waterNormalTex,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.06,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.1
    })
  )
  const matSoil = tracker.track(
    new THREE.MeshStandardMaterial({
      map: soilPbr.map,
      normalMap: soilPbr.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: soilPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.28
    })
  )
  const matTimber = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x7b5638,
      normalMap: sandstonePbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.55
    })
  )
  const matIvory = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xeae0c8,
      roughness: 0.45,
      metalness: 0.05,
      envMapIntensity: 0.75
    })
  )
  const matJade = tracker.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x52a88b,
      roughness: 0.18,
      metalness: 0.1,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35
    })
  )
  const matGrass = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x456141,
      roughness: 0.94,
      envMapIntensity: 0.25
    })
  )
  const matBamboo = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x356438,
      roughness: 0.78,
      envMapIntensity: 0.4
    })
  )
  const matAccentGlow = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0xffe08a,
      emissive: new THREE.Color(0xf0a62e),
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.3
    })
  )
  const matContactShadow = tracker.track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })
  )

  return {
    waterNormalTex,
    glowSpriteTex,
    matBronzePatina,
    matAntiqueBronze,
    matDarkBronzeTrim,
    matGoldRelic,
    matSandstone,
    matTerrazzo,
    matObsidian,
    matPlazaStone,
    matGlass,
    matSkylightGlass,
    matWater,
    matSoil,
    matTimber,
    matIvory,
    matJade,
    matGrass,
    matBamboo,
    matAccentGlow,
    matContactShadow
  }
}

export function createSanxingduiBakedMaterialMap(
  tracker: DisposableTracker
): Record<string, BakedMaterialRecipe> {
  const bakedTerrazzoPbr = tracker.track(createMuseumTerrazzoPbr(1, 1))
  const bakedSandstonePbr = tracker.track(createSandstoneFacadePbr(1, 1))
  const bakedBronzePbr = tracker.track(createBronzePatinaPbr(1, 1))
  const bakedGoldPbr = tracker.track(createHammeredGoldPbr(1, 1))

  return {
    Mat_TerrazzoFloor: {
      map: bakedTerrazzoPbr.map,
      normalMap: bakedTerrazzoPbr.normalMap,
      normalScale: 0.55,
      roughnessMap: bakedTerrazzoPbr.roughnessMap,
      metalness: 0.2,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.05
    },
    Mat_SandstoneWall: {
      map: bakedSandstonePbr.map,
      normalMap: bakedSandstonePbr.normalMap,
      normalScale: 0.95,
      roughnessMap: bakedSandstonePbr.roughnessMap,
      metalness: 0.03,
      envMapIntensity: 0.35
    },
    Mat_ObsidianStone: {
      color: 0x222936,
      normalMap: bakedTerrazzoPbr.normalMap,
      normalScale: 0.28,
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.95
    },
    Mat_BronzeArch: {
      map: bakedBronzePbr.map,
      normalMap: bakedBronzePbr.normalMap,
      normalScale: 1.1,
      roughnessMap: bakedBronzePbr.roughnessMap,
      metalness: 0.72,
      envMapIntensity: 1.25
    },
    Mat_BrushedGold: {
      map: bakedGoldPbr.map,
      normalMap: bakedGoldPbr.normalMap,
      normalScale: 0.55,
      roughnessMap: bakedGoldPbr.roughnessMap,
      metalness: 0.9,
      envMapIntensity: 1.55
    },
    Mat_EmissiveCove: {
      color: 0xffe4a8,
      emissive: 0xffb347,
      emissiveIntensity: 1.55,
      roughness: 0.25,
      skipLightMap: true
    },
    Mat_JadeCove: {
      color: 0x8ef5e0,
      emissive: 0x3ad8b8,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      skipLightMap: true
    }
  }
}
