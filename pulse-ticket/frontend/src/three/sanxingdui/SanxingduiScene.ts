import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { VirtualTourHotspotVO } from '@/types/api'
import type {
  BakedLightmapController,
  BakedLightmapState,
  CameraPreset,
  ColliderBox,
  HotspotRuntime,
  LightingPreset,
  SceneBuildContext,
  VirtualSceneHandle,
  ZoneLabel
} from '../types'
import {
  createBronzePatinaPbr,
  createContactShadowTexture,
  createExcavationSoilPbr,
  createHammeredGoldPbr,
  createMuseumSignTexture,
  createMuseumTerrazzoPbr,
  createSandstoneFacadePbr,
  createSoftGlowTexture,
  createVolumetricBeamMaterial,
  createWaterNormalTexture
} from '../textures'
import { EnvironmentRig } from '../environment'
import { ModelSlotManager } from '../modelSlots'
import { loadBakedLightmapHall, type BakedHallResult } from '../bakedLightmap'

/**
 * High-Fidelity 3D Sanxingdui Museum & Ancient Shu Bronze Civilization Scene (三星堆博物馆):
 * - Studio+Sky Hybrid GPU PMREM IBL reflections for authentic oxidized bronze, hammered gold & obsidian terrazzo
 * - 512x512 Procedural PBR Normal/Roughness maps + Animated Mirror Reflecting Pools
 * - Cinematic Fresnel Volumetric Tyndall Light Shafts (丁达尔光束) + Drifting Museum Dust Motes + Contact AO Shadows
 * - Every Hero Relic registered as a zero-Blender auto-aligned `.glb` replacement slot (Draco-enabled!)
 */
export function createSanxingduiScene(
  hotspotData: VirtualTourHotspotVO[],
  context?: SceneBuildContext
): VirtualSceneHandle {
  const scene = new THREE.Scene()
  const disposables: Array<{ dispose: () => void }> = []
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj)
    return obj
  }

  // ===== 1. Physical Sky + Museum Gallery Hybrid IBL + GLB Slot Manager =====
  const envRig = new EnvironmentRig(scene, context?.renderer ?? null, 'museum-hybrid')
  const slotManager = new ModelSlotManager()

  // ===== 2. Full 512x512 Procedural PBR Material Library =====
  const patinaPbr = track(createBronzePatinaPbr(3, 3))
  const goldPbr = track(createHammeredGoldPbr(2, 2))
  const sandstonePbr = track(createSandstoneFacadePbr(6, 3))
  const terrazzoPbr = track(createMuseumTerrazzoPbr(20, 20))
  const soilPbr = track(createExcavationSoilPbr(6, 2))
  const waterNormalTex = track(createWaterNormalTexture(10, 6))
  const contactShadowTex = track(createContactShadowTexture())
  const glowSpriteTex = track(createSoftGlowTexture())

  const matBronzePatina = track(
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
  const matAntiqueBronze = track(
    new THREE.MeshStandardMaterial({
      color: 0x52442e,
      normalMap: patinaPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.32,
      metalness: 0.84,
      envMapIntensity: 1.65
    })
  )
  const matDarkBronzeTrim = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a231c,
      roughness: 0.34,
      metalness: 0.8,
      envMapIntensity: 1.35
    })
  )
  const matGoldRelic = track(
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
  const matSandstone = track(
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
  const matTerrazzo = track(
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
  const matObsidian = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x161b23,
      roughness: 0.22,
      metalness: 0.26,
      clearcoat: 0.5,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.3
    })
  )
  const matPlazaStone = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2b9a9,
      normalMap: sandstonePbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.45
    })
  )
  const matGlass = track(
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
  const matSkylightGlass = track(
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
  const matWater = track(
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
  const matSoil = track(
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
  const matTimber = track(
    new THREE.MeshStandardMaterial({
      color: 0x7b5638,
      normalMap: sandstonePbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.55
    })
  )
  const matIvory = track(
    new THREE.MeshStandardMaterial({
      color: 0xeae0c8,
      roughness: 0.45,
      metalness: 0.05,
      envMapIntensity: 0.75
    })
  )
  const matJade = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x52a88b,
      roughness: 0.18,
      metalness: 0.1,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35
    })
  )
  const matGrass = track(
    new THREE.MeshStandardMaterial({
      color: 0x456141,
      roughness: 0.94,
      envMapIntensity: 0.25
    })
  )
  const matBamboo = track(
    new THREE.MeshStandardMaterial({
      color: 0x356438,
      roughness: 0.78,
      envMapIntensity: 0.4
    })
  )
  const matAccentGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0xffe08a,
      emissive: new THREE.Color(0xf0a62e),
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.3
    })
  )
  const matContactShadow = track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })
  )

  const proceduralRoot = new THREE.Group()
  proceduralRoot.name = 'SanxingduiProceduralRoot'
  scene.add(proceduralRoot)

  // Interior static architectural shell that seamlessly swaps with Blender Cycles-baked dual-UV GLB
  const proceduralHallShell = new THREE.Group()
  proceduralHallShell.name = 'SanxingduiProceduralHallShell'
  proceduralRoot.add(proceduralHallShell)

  const customModelContainer = new THREE.Group()
  customModelContainer.name = 'CustomGlbModelContainer'
  scene.add(customModelContainer)

  const colliders: ColliderBox[] = []
  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, maxY = 20, label?: string) => {
    colliders.push({ minX, maxX, minZ, maxZ, maxY, label })
  }

  // ===== 3. Lighting Rig (Physical Sun + Museum Gallery Dramatic Spotlights) =====
  const hemiLight = new THREE.HemisphereLight(0xcbe6eb, 0x4f463c, 0.56)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff4df, 2.1)
  sunLight.position.set(75, 110, 65)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 10
  sunLight.shadow.camera.far = 320
  sunLight.shadow.camera.left = -105
  sunLight.shadow.camera.right = 105
  sunLight.shadow.camera.top = 105
  sunLight.shadow.camera.bottom = -105
  sunLight.shadow.bias = -0.00035
  sunLight.shadow.normalBias = 0.045
  scene.add(sunLight)

  const atriumSpot = new THREE.PointLight(0xffd47a, 54, 44, 1.4)
  atriumSpot.position.set(0, 14.5, 2)
  scene.add(atriumSpot)

  const westSpot = new THREE.PointLight(0x6be8d0, 34, 32, 1.45)
  westSpot.position.set(-24, 10.5, -5)
  scene.add(westSpot)

  const eastSpot = new THREE.PointLight(0x6be8d0, 34, 32, 1.45)
  eastSpot.position.set(24, 10.5, -5)
  scene.add(eastSpot)

  const treasureSpot = new THREE.PointLight(0xffcc55, 44, 32, 1.38)
  treasureSpot.position.set(0, 10.2, -31)
  scene.add(treasureSpot)

  const pitSpot = new THREE.PointLight(0xffb466, 30, 42, 1.45)
  pitSpot.position.set(0, 8.0, -64)
  scene.add(pitSpot)

  // Volumetric Tyndall light-shaft shader materials (animated opacity by lighting preset!)
  const beamMatGold = track(createVolumetricBeamMaterial(0xffd47a, 0.14))
  const beamMatJade = track(createVolumetricBeamMaterial(0x70e8d0, 0.11))

  const addVolumetricBeam = (x: number, yCenter: number, z: number, topR: number, bottomR: number, height: number, mat: THREE.ShaderMaterial) => {
    const geom = track(new THREE.CylinderGeometry(topR, bottomR, height, 28, 1, true))
    const mesh = new THREE.Mesh(geom, mat)
    mesh.position.set(x, yCenter, z)
    proceduralRoot.add(mesh)
    return mesh
  }

  scene.fog = new THREE.FogExp2(0xd6e2e4, 0.0019)

  // Helpers
  const contactShadowGeom = track(new THREE.PlaneGeometry(1, 1))
  const addContactShadow = (parent: THREE.Object3D, w: number, d: number, x: number, y: number, z: number, opacity = 0.5) => {
    const mat = opacity === 0.5 ? matContactShadow : track(matContactShadow.clone())
    if (opacity !== 0.5) mat.opacity = opacity
    const m = new THREE.Mesh(contactShadowGeom, mat)
    m.rotation.x = -Math.PI / 2
    m.scale.set(w, d, 1)
    m.position.set(x, y + 0.03, z)
    parent.add(m)
    return m
  }

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true
  ) => {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = castShadow
    mesh.receiveShadow = receiveShadow
    parent.add(mesh)
    return mesh
  }

  /**
   * Builds a museum-grade frameless glass display vitrine with slender brushed-bronze corner mullions.
   */
  const addGlassVitrine = (parent: THREE.Object3D, w: number, h: number, d: number, yCenter: number) => {
    addBox(parent, w, h, d, 0, yCenter, 0, matGlass, false, false)
    const mullionGeom = track(new THREE.BoxGeometry(0.06, h, 0.06))
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const mullion = new THREE.Mesh(mullionGeom, matDarkBronzeTrim)
        mullion.position.set((sx * w) / 2, yCenter, (sz * d) / 2)
        parent.add(mullion)
      }
    }
    addBox(parent, w + 0.14, 0.1, d + 0.14, 0, yCenter + h / 2 + 0.05, 0, matGoldRelic, false)
  }

  const addSignboard = (
    parent: THREE.Object3D,
    title: string,
    subtitle: string,
    x: number,
    y: number,
    z: number,
    w = 5.4,
    h = 1.65,
    rotY = 0
  ) => {
    const tex = track(createMuseumSignTexture(title, subtitle))
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.32, envMapIntensity: 1.15 }))
    const sign = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.22)), mat)
    sign.position.set(x, y, z)
    sign.rotation.y = rotY
    parent.add(sign)
  }

  // ===== 4. Park Ground, Distant Sichuan Hills, Entrance Plaza & Mirror Pools =====
  const parkGround = new THREE.Mesh(track(new THREE.PlaneGeometry(920, 920)), matGrass)
  parkGround.rotation.x = -Math.PI / 2
  parkGround.position.set(0, -0.15, -10)
  parkGround.receiveShadow = true
  proceduralRoot.add(parkGround)

  // Soft distant Guanghan / Duck River hills along perimeter for natural depth
  const matDistantHill = track(new THREE.MeshStandardMaterial({ color: 0x354d41, roughness: 0.96, envMapIntensity: 0.25 }))
  for (const [hx, hz, rx, ry, rz] of [
    [-160, -190, 95, 22, 65],
    [0, -220, 120, 26, 70],
    [165, -185, 90, 20, 60],
    [-210, 40, 75, 16, 110],
    [210, 40, 75, 16, 110]
  ] as Array<[number, number, number, number, number]>) {
    const hill = new THREE.Mesh(track(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), matDistantHill)
    hill.scale.set(rx, ry, rz)
    hill.position.set(hx, -1, hz)
    proceduralRoot.add(hill)
  }

  addBox(proceduralRoot, 118, 0.22, 46, 0, -0.04, 57, matPlazaStone, false, true)
  addBox(proceduralRoot, 11, 0.26, 36, 0, -0.02, 58, matObsidian, false, true)
  addBox(proceduralRoot, 0.35, 0.28, 36, -5.6, -0.01, 58, matGoldRelic, false)
  addBox(proceduralRoot, 0.35, 0.28, 36, 5.6, -0.01, 58, matGoldRelic, false)

  for (const side of [-1, 1]) {
    const px = side * 34
    addBox(proceduralRoot, 36, 0.26, 20, px, -0.02, 56, matWater, false, true)
    addBox(proceduralRoot, 36.8, 0.45, 0.6, px, 0.15, 46, matSandstone, false)
    addBox(proceduralRoot, 36.8, 0.45, 0.6, px, 0.15, 66, matSandstone, false)
    addCollider(px - 18.4, px + 18.4, 46, 66, 5, '迎宾镜面水池')
  }

  // ===== 5. "堆列三星 · 古蜀之眼" Slanted Architectural Facade & Museum Shell =====
  addBox(proceduralHallShell, 82, 1.2, 82, 0, 0.6, -2, matTerrazzo, false, true)

  for (let i = 0; i < 6; i++) {
    const sh = (i + 1) * 0.2
    addBox(proceduralRoot, 18, sh, 1.1, 0, sh / 2, 43.5 - i, matPlazaStone, true, true)
  }

  const leftMound = new THREE.Group()
  leftMound.position.set(-28, 0, 34)
  proceduralRoot.add(leftMound)
  addContactShadow(leftMound, 36, 15, 0, 0, 0, 0.5)
  const leftWall = addBox(leftMound, 32, 13.5, 11, 0, 6.75, 0, matSandstone)
  leftWall.rotation.z = 0.08
  const leftBronzeCap = addBox(leftMound, 33.5, 1.4, 12.2, -0.5, 13.8, 0, matBronzePatina)
  leftBronzeCap.rotation.z = 0.12

  const rightMound = new THREE.Group()
  rightMound.position.set(28, 0, 34)
  proceduralRoot.add(rightMound)
  addContactShadow(rightMound, 36, 15, 0, 0, 0, 0.5)
  const rightWall = addBox(rightMound, 32, 13.5, 11, 0, 6.75, 0, matSandstone)
  rightWall.rotation.z = -0.08
  const rightBronzeCap = addBox(rightMound, 33.5, 1.4, 12.2, 0.5, 13.8, 0, matBronzePatina)
  rightBronzeCap.rotation.z = -0.12

  addBox(proceduralRoot, 26, 2.6, 13, 0, 12.6, 36.5, matBronzePatina)
  addBox(proceduralRoot, 27.2, 0.55, 13.6, 0, 14.1, 36.5, matGoldRelic, false)
  const eyeRing = new THREE.Mesh(track(new THREE.TorusGeometry(2.6, 0.32, 16, 40)), matGoldRelic)
  eyeRing.position.set(0, 12.6, 43.2)
  eyeRing.scale.set(2.1, 0.65, 1)
  proceduralRoot.add(eyeRing)
  const eyePupil = new THREE.Mesh(track(new THREE.SphereGeometry(1.15, 20, 16)), matAccentGlow)
  eyePupil.position.set(0, 12.6, 42.9)
  eyePupil.scale.set(1.2, 0.9, 0.45)
  proceduralRoot.add(eyePupil)

  addSignboard(proceduralRoot, '三星堆博物馆', 'SANXINGDUI MUSEUM · 古蜀青铜文明', 0, 8.6, 42.8, 7.6, 2.2)

  // Perimeter gallery walls + subtle warm floor-cove light lines (replaced by Blender Cycles baked hall when active)
  addBox(proceduralHallShell, 2.6, 12.5, 76, -40, 6.85, -3, matSandstone)
  addBox(proceduralHallShell, 2.6, 12.5, 76, 40, 6.85, -3, matSandstone)
  addBox(proceduralHallShell, 31, 12.5, 2.6, -25.5, 6.85, -42, matSandstone)
  addBox(proceduralHallShell, 31, 12.5, 2.6, 25.5, 6.85, -42, matSandstone)
  addBox(proceduralHallShell, 0.16, 0.14, 72, -38.6, 1.32, -3, matAccentGlow, false, false)
  addBox(proceduralHallShell, 0.16, 0.14, 72, 38.6, 1.32, -3, matAccentGlow, false, false)

  addBox(proceduralHallShell, 22, 3.2, 2.8, 0, 11.4, -42, matBronzePatina)
  addBox(proceduralHallShell, 82.6, 1.0, 3.4, 0, 13.4, -42, matBronzePatina, false)
  addBox(proceduralHallShell, 3.4, 1.0, 77, -40, 13.4, -3, matBronzePatina, false)
  addBox(proceduralHallShell, 3.4, 1.0, 77, 40, 13.4, -3, matBronzePatina, false)

  for (let tz = -36; tz <= 28; tz += 16) {
    addBox(proceduralHallShell, 80, 0.55, 0.65, 0, 13.6, tz, matDarkBronzeTrim, false)
  }
  for (const tx of [-28, -14, 14, 28]) {
    addBox(proceduralHallShell, 0.55, 0.55, 74, tx, 13.6, -3, matDarkBronzeTrim, false)
  }
  const skylightWest = new THREE.Mesh(track(new THREE.PlaneGeometry(25, 72)), matSkylightGlass)
  skylightWest.rotation.x = Math.PI / 2
  skylightWest.position.set(-27, 13.85, -3)
  proceduralRoot.add(skylightWest)
  const skylightEast = new THREE.Mesh(track(new THREE.PlaneGeometry(25, 72)), matSkylightGlass)
  skylightEast.rotation.x = Math.PI / 2
  skylightEast.position.set(27, 13.85, -3)
  proceduralRoot.add(skylightEast)

  addCollider(-44, -11.5, 28.5, 40.5, 20, '博物馆西前墙')
  addCollider(11.5, 44, 28.5, 40.5, 20, '博物馆东前墙')
  addCollider(-42.5, -38.2, -43, 38, 20, '博物馆西侧墙')
  addCollider(38.2, 42.5, -43, 38, 20, '博物馆东侧墙')
  addCollider(-42, -9.8, -43.5, -40.5, 20, '博物馆北西墙')
  addCollider(9.8, 42, -43.5, -40.5, 20, '博物馆北东墙')

  // ===== 6. Central Atrium: 一号青铜神树 (Replaceable GLB Slot `sacred-tree`) =====
  const treeGroup = new THREE.Group()
  treeGroup.name = 'SacredBronzeTree'
  treeGroup.position.set(0, 1.2, 0)
  proceduralRoot.add(treeGroup)

  const treePlinthProc = new THREE.Group()
  treePlinthProc.position.set(0, 1.2, 0)
  proceduralHallShell.add(treePlinthProc)

  addContactShadow(treePlinthProc, 17, 17, 0, 0, 0, 0.58)
  const plinth1 = new THREE.Mesh(track(new THREE.CylinderGeometry(6.8, 7.4, 0.65, 40)), matObsidian)
  plinth1.position.y = 0.32
  plinth1.receiveShadow = true
  treePlinthProc.add(plinth1)

  const glowRing = new THREE.Mesh(track(new THREE.TorusGeometry(6.9, 0.12, 12, 56)), matAccentGlow)
  glowRing.rotation.x = Math.PI / 2
  glowRing.position.y = 0.68
  treePlinthProc.add(glowRing)

  const guardRing = new THREE.Mesh(
    track(new THREE.CylinderGeometry(7.2, 7.2, 1.15, 44, 1, true)),
    matGlass
  )
  guardRing.position.y = 0.72
  treeGroup.add(guardRing)
  const guardTop = new THREE.Mesh(track(new THREE.TorusGeometry(7.2, 0.08, 10, 56)), matGoldRelic)
  guardTop.rotation.x = Math.PI / 2
  guardTop.position.y = 1.3
  treeGroup.add(guardTop)

  // Volumetric skylight shaft spotlighting the Sacred Bronze Tree
  addVolumetricBeam(0, 8.2, 0, 2.8, 7.4, 12.6, beamMatGold)

  // Procedural Sacred Tree fallback group (automatically hidden when GLB slot is active!)
  const sacredTreeFallback = new THREE.Group()
  sacredTreeFallback.name = 'SacredBronzeTreeProcedural'
  treeGroup.add(sacredTreeFallback)

  const mountainBase = new THREE.Mesh(track(new THREE.ConeGeometry(3.4, 2.2, 8)), matBronzePatina)
  mountainBase.position.y = 1.7
  mountainBase.castShadow = true
  sacredTreeFallback.add(mountainBase)
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const leg = new THREE.Mesh(track(new THREE.ConeGeometry(1.3, 2.1, 8)), matBronzePatina)
    leg.position.set(Math.cos(a) * 2.1, 1.55, Math.sin(a) * 2.1)
    leg.castShadow = true
    sacredTreeFallback.add(leg)
  }

  const trunkMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.74, 10.6, 18)), matBronzePatina)
  trunkMesh.position.y = 7.4
  trunkMesh.castShadow = true
  sacredTreeFallback.add(trunkMesh)

  const solarBirds: THREE.Group[] = []
  const tierHeights = [5.2, 8.2, 11.1]
  const tierRadii = [4.9, 4.2, 3.3]
  const birdBodyGeom = track(new THREE.ConeGeometry(0.32, 0.95, 10))
  const birdWingGeom = track(new THREE.BoxGeometry(1.18, 0.08, 0.36))
  const fruitGeom = track(new THREE.SphereGeometry(0.22, 10, 10))

  tierHeights.forEach((ty, tierIdx) => {
    const rad = tierRadii[tierIdx]
    const angleOffset = tierIdx * (Math.PI / 3)

    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.65 - tierIdx * 0.08, 0.14, 10, 20)), matGoldRelic)
    collar.rotation.x = Math.PI / 2
    collar.position.y = ty
    sacredTreeFallback.add(collar)

    for (let b = 0; b < 3; b++) {
      const angle = angleOffset + (b * Math.PI * 2) / 3
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cos * 0.45, ty, sin * 0.45),
        new THREE.Vector3(cos * (rad * 0.45), ty + 1.15, sin * (rad * 0.45)),
        new THREE.Vector3(cos * (rad * 0.85), ty - 0.15, sin * (rad * 0.85)),
        new THREE.Vector3(cos * rad, ty + 0.55, sin * rad)
      ])
      const branch = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 22, 0.16 - tierIdx * 0.02, 10, false)), matBronzePatina)
      branch.castShadow = true
      sacredTreeFallback.add(branch)

      const fruit = new THREE.Mesh(fruitGeom, matGoldRelic)
      fruit.position.set(cos * (rad * 0.72), ty - 0.48, sin * (rad * 0.72))
      sacredTreeFallback.add(fruit)

      const bird = new THREE.Group()
      bird.position.set(cos * rad, ty + 0.82, sin * rad)
      bird.rotation.y = -angle + Math.PI / 2
      const body = new THREE.Mesh(birdBodyGeom, matGoldRelic)
      body.rotation.x = Math.PI / 2.6
      bird.add(body)
      const wings = new THREE.Mesh(birdWingGeom, matGoldRelic)
      wings.position.set(0, 0.15, 0)
      wings.rotation.z = 0.15
      bird.add(wings)
      sacredTreeFallback.add(bird)
      solarBirds.push(bird)
    }
  })

  const crownSun = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.75, 0)), matGoldRelic)
  crownSun.position.y = 13.1
  sacredTreeFallback.add(crownSun)

  const dragonPts: THREE.Vector3[] = []
  for (let i = 0; i <= 28; i++) {
    const t = i / 28
    const theta = t * Math.PI * 4.2
    const r = 0.95 + (1 - t) * 0.45
    const y = 11.4 - t * 8.4
    dragonPts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r))
  }
  const dragonBody = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dragonPts), 48, 0.22, 10, false)),
    matAntiqueBronze
  )
  dragonBody.castShadow = true
  sacredTreeFallback.add(dragonBody)
  const dragonHead = new THREE.Mesh(track(new THREE.ConeGeometry(0.45, 1.15, 8)), matGoldRelic)
  dragonHead.position.copy(dragonPts[dragonPts.length - 1])
  dragonHead.rotation.x = Math.PI
  sacredTreeFallback.add(dragonHead)

  slotManager.registerSlot(
    {
      id: 'sacred-tree',
      label: '一号青铜神树',
      category: 'relic',
      defaultPath: '/models/sanxingdui/sacred-tree.glb',
      anchor: { x: 0, y: 0.70, z: 0 },
      targetHeight: 11.6,
      maxFootprint: 10.5,
      rotationY: 0,
      recommendedSource: '混元3D / Tripo 图生3D 或 Sketchfab 三星堆青铜神树扫描件',
      promptHint: 'Sanxingdui No.1 Sacred Bronze Tree ancient Chinese Shu relic, oxidized green bronze patina with three tiers of curved branches, nine golden sun birds and coiled bronze dragon, museum 3D scan PBR'
    },
    treeGroup,
    sacredTreeFallback
  )

  addCollider(-7.5, 7.5, -7.5, 7.5, 15, '一号青铜神树展台')

  // ===== 7. West Gallery: 青铜大立人像 (Replaceable GLB Slot `standing-figure`) =====
  const westGroup = new THREE.Group()
  westGroup.name = 'BronzeStandingFigureGallery'
  westGroup.position.set(-24, 1.2, -8)
  proceduralRoot.add(westGroup)

  const westShellProc = new THREE.Group()
  westShellProc.position.set(-24, 1.2, -8)
  proceduralHallShell.add(westShellProc)

  addContactShadow(westShellProc, 9.8, 9.8, 0, 0, 0, 0.55)
  addBox(westShellProc, 7.0, 1.4, 7.0, 0, 0.7, 0, matObsidian)
  addBox(westShellProc, 7.2, 0.14, 7.2, 0, 1.42, 0, matGoldRelic, false)
  addBox(westShellProc, 1.2, 9.5, 13, -7.2, 4.75, 0, matObsidian)
  addSignboard(westGroup, '青铜大立人像', '东方青铜雕像之冠 · 通高 2.608 米', -6.45, 7.8, 0, 5.2, 1.5, Math.PI / 2)
  addVolumetricBeam(-24, 7.8, -8, 1.8, 4.6, 11.8, beamMatJade)

  const standingFigureFallback = new THREE.Group()
  standingFigureFallback.name = 'StandingFigureProcedural'
  westGroup.add(standingFigureFallback)

  addBox(standingFigureFallback, 2.4, 1.5, 2.4, 0, 2.15, 0, matBronzePatina)
  addBox(standingFigureFallback, 1.9, 0.5, 1.9, 0, 3.1, 0, matAntiqueBronze)

  const robe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.78, 3.4, 14)), matBronzePatina)
  robe.position.y = 5.05
  robe.castShadow = true
  standingFigureFallback.add(robe)
  addBox(standingFigureFallback, 0.28, 3.1, 0.15, 0, 5.05, 0.65, matGoldRelic, false)

  addBox(standingFigureFallback, 2.1, 0.5, 0.75, 0, 6.65, 0, matBronzePatina)
  const leftArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 1.6, 10)), matBronzePatina)
  leftArm.position.set(-0.92, 6.1, 0.55)
  leftArm.rotation.x = -0.8
  standingFigureFallback.add(leftArm)
  const leftHandRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.12, 10, 20)), matGoldRelic)
  leftHandRing.position.set(-0.25, 6.25, 1.25)
  standingFigureFallback.add(leftHandRing)

  const rightArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 1.6, 10)), matBronzePatina)
  rightArm.position.set(0.92, 6.45, 0.55)
  rightArm.rotation.x = -1.1
  standingFigureFallback.add(rightArm)
  const rightHandRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.12, 10, 20)), matGoldRelic)
  rightHandRing.position.set(0.25, 6.95, 1.15)
  standingFigureFallback.add(rightHandRing)

  addBox(standingFigureFallback, 0.85, 1.15, 0.9, 0, 7.45, 0, matBronzePatina)
  addBox(standingFigureFallback, 1.15, 0.85, 1.0, 0, 8.45, 0, matGoldRelic)
  const crownTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.55, 0.65, 12)), matBronzePatina)
  crownTop.position.y = 9.15
  standingFigureFallback.add(crownTop)

  slotManager.registerSlot(
    {
      id: 'standing-figure',
      label: '青铜大立人像',
      category: 'relic',
      defaultPath: '/models/sanxingdui/standing-figure.glb',
      anchor: { x: 0, y: 1.48, z: 0 },
      targetHeight: 8.1,
      maxFootprint: 4.8,
      rotationY: Math.PI / 3.5,
      recommendedSource: '混元3D / Tripo 图生3D 或 Sketchfab 扫描件',
      promptHint: 'Sanxingdui Bronze Standing Figure statue, ancient Chinese Shu king wearing ornate ceremonial robes and tall crown with oversized ring-forming hands, oxidized bronze patina museum 3D scan'
    },
    westGroup,
    standingFigureFallback
  )

  // Flanking bronze human heads with gold masks (戴金面罩青铜人头像)
  for (const hz of [-11, 11]) {
    addContactShadow(westShellProc, 3.2, 3.2, -1.5, 0, hz, 0.45)
    addBox(westShellProc, 2.2, 1.8, 2.2, -1.5, 0.9, hz, matObsidian)
    const headBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 1.25, 0.85)), matBronzePatina)
    headBase.position.set(-1.5, 2.45, hz)
    headBase.castShadow = true
    westGroup.add(headBase)
    addBox(westGroup, 0.14, 0.95, 0.88, -1.04, 2.5, hz, matGoldRelic, false)
  }

  addCollider(-32.2, -19.8, -15.5, 4.5, 14, '青铜大立人像展台')

  // ===== 8. East Gallery: 青铜纵目面具 (Replaceable GLB Slot `protruding-mask`) =====
  const eastGroup = new THREE.Group()
  eastGroup.name = 'ProtrudingEyeMaskGallery'
  eastGroup.position.set(24, 1.2, -8)
  proceduralRoot.add(eastGroup)

  const eastShellProc = new THREE.Group()
  eastShellProc.position.set(24, 1.2, -8)
  proceduralHallShell.add(eastShellProc)

  addContactShadow(eastShellProc, 10.2, 10.2, 0, 0, 0, 0.55)
  addBox(eastShellProc, 7.6, 1.4, 7.6, 0, 0.7, 0, matObsidian)
  addBox(eastShellProc, 7.8, 0.14, 7.8, 0, 1.42, 0, matGoldRelic, false)
  addBox(eastShellProc, 1.2, 9.5, 14, 7.2, 4.75, 0, matObsidian)
  addSignboard(eastGroup, '青铜纵目面具', '宽 1.38 米 · 千里眼顺风耳神格化身', 6.45, 7.8, 0, 5.2, 1.5, -Math.PI / 2)
  addVolumetricBeam(24, 7.8, -8, 1.8, 4.8, 11.8, beamMatJade)

  const maskFallback = new THREE.Group()
  maskFallback.name = 'ProtrudingEyeMaskProcedural'
  eastGroup.add(maskFallback)

  const maskObj = new THREE.Group()
  maskObj.position.set(0, 4.6, 0)
  maskObj.rotation.y = -Math.PI / 2.2
  maskFallback.add(maskObj)

  addBox(maskObj, 3.8, 2.6, 0.65, 0, 0, 0, matBronzePatina)
  addBox(maskObj, 3.9, 0.35, 0.85, 0, 0.78, 0.18, matAntiqueBronze)
  for (const side of [-1, 1]) {
    const eyeCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.36, 2.1, 18)), matBronzePatina)
    eyeCyl.rotation.x = Math.PI / 2
    eyeCyl.position.set(side * 1.05, 0.22, 1.2)
    eyeCyl.castShadow = true
    maskObj.add(eyeCyl)

    const irisRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.28, 0.06, 10, 22)), matGoldRelic)
    irisRing.position.set(side * 1.05, 0.22, 2.26)
    maskObj.add(irisRing)

    const ear = addBox(maskObj, 2.2, 1.9, 0.25, side * 2.75, 0.25, -0.15, matBronzePatina)
    ear.rotation.z = side * 0.28
    ear.rotation.y = -side * 0.22
  }

  const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.42, 1.15, 4)), matAntiqueBronze)
  nose.position.set(0, -0.18, 0.58)
  nose.rotation.x = Math.PI / 4
  maskObj.add(nose)
  addBox(maskObj, 2.4, 0.22, 0.35, 0, -0.82, 0.32, matGoldRelic, false)

  const crestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.9, 0.35),
    new THREE.Vector3(0, 2.2, 0.75),
    new THREE.Vector3(0, 3.1, 0.15),
    new THREE.Vector3(0, 2.75, -0.35)
  ])
  const crest = new THREE.Mesh(track(new THREE.TubeGeometry(crestCurve, 22, 0.2, 10, false)), matGoldRelic)
  crest.castShadow = true
  maskObj.add(crest)
  addBox(maskFallback, 0.35, 2.2, 0.35, 0, 2.4, 0, matDarkBronzeTrim)

  slotManager.registerSlot(
    {
      id: 'protruding-mask',
      label: '青铜纵目面具',
      category: 'relic',
      defaultPath: '/models/sanxingdui/protruding-mask.glb',
      anchor: { x: 0, y: 1.5, z: 0 },
      targetHeight: 6.2,
      maxFootprint: 6.8,
      rotationY: -Math.PI / 2.2,
      recommendedSource: '混元3D / Tripo 图生3D 或 Sketchfab 三星堆纵目面具',
      promptHint: 'Sanxingdui Bronze Mask with Protruding Eyes, giant ancient Chinese Shu bronze mask with cylindrical protruding pupils, huge winged ears and ornate scrolled Kuilong forehead crest, authentic verdigris bronze patina'
    },
    eastGroup,
    maskFallback
  )

  addCollider(19.8, 32.2, -15.5, 4.5, 14, '青铜纵目面具展台')

  // ===== 9. North Treasure Dais: 黄金面具 · 金杖 · 太阳轮 (All Replaceable GLB Slots!) =====
  addBox(proceduralHallShell, 26, 1.2, 14, 0, 1.8, -33, matObsidian, false, true)
  for (let i = 0; i < 6; i++) {
    const sh = (i + 1) * 0.2
    addBox(proceduralHallShell, 14, sh, 0.75, 0, 1.2 + sh / 2, -22.4 - i * 0.65, matObsidian, true, true)
  }
  addSignboard(proceduralRoot, '黄金面具与金杖珍宝台', '古蜀王权礼器与太阳崇拜', 0, 9.2, -39.5, 6.2, 1.6)
  addVolumetricBeam(0, 8.2, -32, 2.0, 5.2, 11.4, beamMatGold)

  // Center Vitrine: Hammered 24K Gold Mask
  const goldMaskPed = new THREE.Group()
  goldMaskPed.position.set(0, 2.4, -32)
  proceduralRoot.add(goldMaskPed)
  addContactShadow(proceduralHallShell, 4.6, 4.6, 0, 2.4, -32, 0.5)
  addBox(proceduralHallShell, 3.4, 1.5, 3.4, 0, 3.15, -32, matObsidian)
  addGlassVitrine(goldMaskPed, 3.2, 3.4, 3.2, 3.2)

  const goldMaskFallback = new THREE.Group()
  goldMaskFallback.position.set(0, 3.1, 0)
  goldMaskPed.add(goldMaskFallback)
  addBox(goldMaskFallback, 1.85, 1.55, 0.22, 0, 0, 0, matGoldRelic)
  addBox(goldMaskFallback, 0.52, 0.22, 0.28, -0.45, 0.22, 0.06, matObsidian, false)
  addBox(goldMaskFallback, 0.52, 0.22, 0.28, 0.45, 0.22, 0.06, matObsidian, false)
  addBox(goldMaskFallback, 0.24, 0.65, 0.34, 0, -0.05, 0.14, matGoldRelic)
  addBox(goldMaskFallback, 0.85, 0.14, 0.28, 0, -0.48, 0.06, matObsidian, false)

  slotManager.registerSlot(
    {
      id: 'gold-mask',
      label: '黄金面具',
      category: 'relic',
      defaultPath: '/models/sanxingdui/gold-mask.glb',
      anchor: { x: 0, y: 1.54, z: 0 },
      targetHeight: 2.35,
      maxFootprint: 2.3,
      rotationY: 0,
      recommendedSource: '混元3D / Tripo 图生3D（单件出图效果极惊艳）',
      promptHint: 'Sanxingdui hammered 24K ancient gold mask artifact, thin wrinkled gold foil with hollow almond eyes and sharp nose bridge, museum lighting PBR 3D model'
    },
    goldMaskPed,
    goldMaskFallback
  )

  // West Vitrine: Royal Gold Scepter
  const scepterPed = new THREE.Group()
  scepterPed.position.set(-7.5, 2.4, -32)
  proceduralRoot.add(scepterPed)
  addContactShadow(proceduralHallShell, 6.2, 3.4, -7.5, 2.4, -32, 0.48)
  addBox(proceduralHallShell, 5.2, 1.4, 2.2, -7.5, 3.1, -32, matObsidian)
  addGlassVitrine(scepterPed, 5.0, 2.4, 2.0, 2.6)

  const scepterFallback = new THREE.Group()
  scepterPed.add(scepterFallback)
  const scepterRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 18)), matGoldRelic)
  scepterRod.rotation.z = Math.PI / 2
  scepterRod.position.y = 2.4
  scepterFallback.add(scepterRod)

  slotManager.registerSlot(
    {
      id: 'gold-scepter',
      label: '古蜀金杖',
      category: 'relic',
      defaultPath: '/models/sanxingdui/gold-scepter.glb',
      anchor: { x: 0, y: 1.44, z: 0 },
      targetHeight: 0.95,
      maxFootprint: 4.2,
      rotationY: 0,
      recommendedSource: '混元3D / Tripo 图生3D',
      promptHint: 'Sanxingdui royal ancient gold scepter rod engraved with bird, fish and human crown motifs, hammered 24k gold artifact museum 3D scan'
    },
    scepterPed,
    scepterFallback
  )

  // East Vitrine: Bronze Sun Wheel
  const wheelPed = new THREE.Group()
  wheelPed.position.set(7.5, 2.4, -32)
  proceduralRoot.add(wheelPed)
  addContactShadow(proceduralHallShell, 4.4, 3.6, 7.5, 2.4, -32, 0.48)
  addBox(proceduralHallShell, 3.2, 1.4, 2.6, 7.5, 3.1, -32, matObsidian)
  addGlassVitrine(wheelPed, 3.0, 3.2, 2.4, 3.0)

  const sunWheel = new THREE.Group()
  sunWheel.position.set(0, 3.0, 0)
  wheelPed.add(sunWheel)
  const outerRim = new THREE.Mesh(track(new THREE.TorusGeometry(1.05, 0.1, 12, 36)), matBronzePatina)
  sunWheel.add(outerRim)
  const hub = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 16, 12)), matGoldRelic)
  sunWheel.add(hub)
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.05, 10)), matBronzePatina)
    spoke.rotation.z = (s * Math.PI * 2) / 5
    sunWheel.add(spoke)
  }

  slotManager.registerSlot(
    {
      id: 'sun-wheel',
      label: '青铜太阳轮',
      category: 'relic',
      defaultPath: '/models/sanxingdui/sun-wheel.glb',
      anchor: { x: 0, y: 1.44, z: 0 },
      targetHeight: 2.35,
      maxFootprint: 2.2,
      rotationY: 0,
      recommendedSource: '混元3D / Tripo 图生3D 或 Sketchfab',
      promptHint: 'Sanxingdui ancient five-spoke bronze sun wheel artifact, circular outer rim with central dome hub and five sun rays, oxidized turquoise bronze patina'
    },
    wheelPed,
    sunWheel
  )

  addCollider(-10.5, 10.5, -34.2, -29.8, 8, '黄金珍宝展柜')

  // ===== 10. Floating Warm Museum Dust Motes in Atrium Light Shafts =====
  const dustCount = 150
  const dustPositions = new Float32Array(dustCount * 3)
  const dustBaseY = new Float32Array(dustCount)
  for (let i = 0; i < dustCount; i++) {
    const rx = (Math.sin(i * 19.3) * 0.5) * 62
    const ry = 2.4 + ((i * 7.13) % 10.2)
    const rz = -35 + ((i * 11.7) % 62)
    dustPositions[i * 3] = rx
    dustPositions[i * 3 + 1] = ry
    dustPositions[i * 3 + 2] = rz
    dustBaseY[i] = ry
  }
  const dustGeom = track(new THREE.BufferGeometry())
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
  const dustMat = track(
    new THREE.PointsMaterial({
      map: glowSpriteTex,
      color: 0xffdf9a,
      size: 0.34,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  const dustPoints = new THREE.Points(dustGeom, dustMat)
  proceduralRoot.add(dustPoints)

  // ===== 11. Northern Archaeological Park: 古蜀祭祀坑遗址区 =====
  addBox(proceduralRoot, 14, 0.35, 13, 0, 1.05, -47.5, matTimber, true, true)
  addBox(proceduralRoot, 14, 1.05, 0.14, 0, 1.72, -53.9, matGlass, false)
  addBox(proceduralRoot, 14.2, 0.12, 0.18, 0, 2.26, -53.9, matGoldRelic, false)

  for (let cz = -52; cz >= -78; cz -= 8.5) {
    const arch = new THREE.Mesh(
      track(new THREE.TorusGeometry(22, 0.32, 10, 32, Math.PI)),
      matDarkBronzeTrim
    )
    arch.position.set(0, 0.5, cz)
    proceduralRoot.add(arch)
  }
  const canopyGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(22.2, 22.2, 28, 28, 1, true, 0, Math.PI)),
    matSkylightGlass
  )
  canopyGlass.rotation.z = Math.PI / 2
  canopyGlass.rotation.y = Math.PI / 2
  canopyGlass.position.set(0, 0.5, -65)
  proceduralRoot.add(canopyGlass)

  addBox(proceduralRoot, 36, 1.2, 24, 0, -0.55, -66, matSoil, false, true)
  for (const pitX of [-8.5, 8.5]) {
    addBox(proceduralRoot, 13, 0.25, 16, pitX, -0.05, -66, matSoil, false, true)
    addBox(proceduralRoot, 13.4, 0.5, 0.4, pitX, 0.2, -58, matTimber)
    addBox(proceduralRoot, 13.4, 0.5, 0.4, pitX, 0.2, -74, matTimber)
    addBox(proceduralRoot, 0.4, 0.5, 16.4, pitX - 6.5, 0.2, -66, matTimber)
    addBox(proceduralRoot, 0.4, 0.5, 16.4, pitX + 6.5, 0.2, -66, matTimber)

    for (let k = 0; k < 4; k++) {
      const tuskCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(pitX - 3.2 + k * 1.9, 0.22, -69 + k * 1.4),
        new THREE.Vector3(pitX - 1.5 + k * 1.4, 0.42, -65 + k * 1.1),
        new THREE.Vector3(pitX + 0.8 + k * 0.8, 0.18, -62 + k * 0.9)
      ])
      const tusk = new THREE.Mesh(track(new THREE.TubeGeometry(tuskCurve, 14, 0.14, 8, false)), matIvory)
      proceduralRoot.add(tusk)
    }
    const bronzeZun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.42, 1.1, 14)), matBronzePatina)
    bronzeZun.position.set(pitX - 2.2, 0.55, -63.5)
    bronzeZun.rotation.z = 0.45
    proceduralRoot.add(bronzeZun)
    addBox(proceduralRoot, 0.95, 0.95, 0.95, pitX + 2.6, 0.48, -67.5, matJade)
  }

  addCollider(-22, 22, -78, -53.8, 5, '祭祀坑考古保护区')

  // ===== 12. Sichuan Bamboo Groves =====
  const bambooClusters: [number, number][] = [
    [-54, 48], [-56, 20], [-54, -12], [-52, -46], [-44, -74],
    [54, 48], [56, 20], [54, -12], [52, -46], [44, -74]
  ]
  const stalkGeom = track(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 8))
  const leafGeom = track(new THREE.ConeGeometry(2.1, 4.2, 8))
  for (const [bx, bz] of bambooClusters) {
    addContactShadow(proceduralRoot, 6.2, 6.2, bx, -0.1, bz, 0.36)
    for (let s = 0; s < 3; s++) {
      const ox = bx + (s - 1) * 1.4
      const oz = bz + ((s % 2) - 0.5) * 1.6
      const stalk = new THREE.Mesh(stalkGeom, matBamboo)
      stalk.position.set(ox, 4.75, oz)
      stalk.castShadow = true
      proceduralRoot.add(stalk)
      const foliage = new THREE.Mesh(leafGeom, matBamboo)
      foliage.position.set(ox, 9.6, oz)
      foliage.castShadow = true
      proceduralRoot.add(foliage)
    }
  }

  // ===== 13. Interactive 3D Landmark Hotspots =====
  const hotspots: HotspotRuntime[] = []
  const markerOuterGeom = track(new THREE.OctahedronGeometry(0.82, 0))
  const markerRingGeom = track(new THREE.TorusGeometry(1.3, 0.08, 10, 28))
  const markerBeamGeom = track(new THREE.CylinderGeometry(0.06, 0.14, 2.8, 10))
  const markerHitGeom = track(new THREE.SphereGeometry(2.1, 10, 8))

  const markerCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x62e8c8,
      emissive: new THREE.Color(0x1f9c85),
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.65
    })
  )
  const markerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf7d57a,
      transparent: true,
      opacity: 0.85
    })
  )
  const markerBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x52d6b6,
      transparent: true,
      opacity: 0.24
    })
  )
  const markerHitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
  )

  for (const h of hotspotData) {
    const group = new THREE.Group()
    group.position.set(h.markerX, h.markerY, h.markerZ)

    const gem = new THREE.Mesh(markerOuterGeom, markerCoreMat)
    group.add(gem)

    const ring = new THREE.Mesh(markerRingGeom, markerRingMat)
    ring.rotation.x = Math.PI / 2
    group.add(ring)

    const beam = new THREE.Mesh(markerBeamGeom, markerBeamMat)
    beam.position.y = -2.0
    group.add(beam)

    const hitMesh = new THREE.Mesh(markerHitGeom, markerHitMat)
    hitMesh.userData = { hotspotId: h.id }
    group.add(hitMesh)

    scene.add(group)
    hotspots.push({ data: h, hitMesh, group, baseY: h.markerY })
  }

  // ===== 14. Terrain Elevation, Zones & Presets =====
  const getGroundHeight = (x: number, z: number): number => {
    if (Math.abs(x) <= 13 && z <= -26 && z >= -40) return 2.4
    if (Math.abs(x) <= 7.2 && z < -22 && z > -26) {
      const t = (-22 - z) / 4.0
      return 1.2 + Math.min(1.2, Math.max(0, t * 1.2))
    }
    if (Math.abs(x) <= 40 && z <= 38 && z >= -42) return 1.2
    if (Math.abs(x) <= 7.2 && z < -42 && z >= -54) return 1.2
    if (Math.abs(x) <= 9.2 && z > 38 && z <= 44) {
      const t = (44 - z) / 6.0
      return Math.min(1.2, Math.max(0, t * 1.2))
    }
    return 0
  }

  const zones: ZoneLabel[] = [
    { id: 'plaza', name: '堆列三星迎宾广场', minX: -60, maxX: 60, minZ: 40, maxZ: 78 },
    { id: 'atrium', name: '一号青铜神树中庭', minX: -15, maxX: 15, minZ: -16, maxZ: 34 },
    { id: 'west-gallery', name: '西展厅 · 青铜大立人', minX: -40, maxX: -15, minZ: -25, maxZ: 22 },
    { id: 'east-gallery', name: '东展厅 · 青铜纵目面具', minX: 15, maxX: 40, minZ: -25, maxZ: 22 },
    { id: 'treasure-dais', name: '黄金面具与金杖珍宝台', minX: -16, maxX: 16, minZ: -41, maxZ: -22 },
    { id: 'pits', name: '古蜀祭祀坑观测栈道', minX: -25, maxX: 25, minZ: -80, maxZ: -41 }
  ]

  const getZoneName = (x: number, z: number): string => {
    for (const zDef of zones) {
      if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) return zDef.name
    }
    return '三星堆博物馆园区'
  }

  const presets: CameraPreset[] = [
    { id: 'museum-aerial', label: '馆区鸟瞰', position: { x: 68, y: 58, z: 76 }, target: { x: 0, y: 5, z: -8 } },
    { id: 'sacred-tree-atrium', label: '神树中庭', position: { x: 13, y: 10.2, z: 18 }, target: { x: 0, y: 7.4, z: 0 } },
    { id: 'bronze-relics', label: '纵目与立人', position: { x: 0, y: 10.8, z: 22 }, target: { x: 0, y: 5.5, z: -14 } },
    { id: 'excavation-pits', label: '祭祀坑遗址', position: { x: 0, y: 9.2, z: -47 }, target: { x: 0, y: 0.4, z: -66 } }
  ]

  // ===== 15. Physical Sky + Hybrid Gallery IBL Lighting Switcher =====
  const applyLighting = (preset: LightingPreset) => {
    lastLightingPreset = preset
    const sample = envRig.applyPreset(preset)
    sunLight.position.copy(sample.sunDirection).multiplyScalar(145)
    sunLight.color.setHex(sample.sunColorHex)
    scene.fog = new THREE.FogExp2(sample.fogColorHex, sample.fogDensity)

    if (preset === 'morning') {
      sunLight.intensity = 1.55
      hemiLight.color.setHex(0xcbe2ee)
      hemiLight.groundColor.setHex(0x5c5347)
      hemiLight.intensity = 0.42
      atriumSpot.intensity = 30
      westSpot.intensity = 20
      eastSpot.intensity = 20
      treasureSpot.intensity = 26
      pitSpot.intensity = 18
      beamMatGold.uniforms.uOpacity.value = 0.13
      beamMatJade.uniforms.uOpacity.value = 0.1
      dustMat.opacity = 0.38
      matAccentGlow.emissiveIntensity = 0.95
    } else if (preset === 'sunset') {
      // Dramatic Ancient Shu twilight museum with radiant gold/jade Tyndall shafts
      sunLight.intensity = 1.45
      hemiLight.color.setHex(0x8ea4cc)
      hemiLight.groundColor.setHex(0x362e29)
      hemiLight.intensity = 0.34
      atriumSpot.intensity = 52
      westSpot.intensity = 38
      eastSpot.intensity = 38
      treasureSpot.intensity = 46
      pitSpot.intensity = 36
      beamMatGold.uniforms.uOpacity.value = 0.2
      beamMatJade.uniforms.uOpacity.value = 0.16
      dustMat.opacity = 0.58
      matAccentGlow.emissiveIntensity = 1.45
    } else {
      sunLight.intensity = 1.7
      hemiLight.color.setHex(0xd2eaee)
      hemiLight.groundColor.setHex(0x635b50)
      hemiLight.intensity = 0.46
      atriumSpot.intensity = 32
      westSpot.intensity = 22
      eastSpot.intensity = 22
      treasureSpot.intensity = 28
      pitSpot.intensity = 20
      beamMatGold.uniforms.uOpacity.value = 0.11
      beamMatJade.uniforms.uOpacity.value = 0.08
      dustMat.opacity = 0.34
      matAccentGlow.emissiveIntensity = 0.85
    }

    syncBakedVisibilityAndLighting()
  }

  // ===== 16. Blender Cycles Dual-UV Baked GI Hall Integration (TEXCOORD_0 PBR + TEXCOORD_1 LightMap) =====
  let bakedHall: BakedHallResult | null = null
  let isDisposed = false
  let lastLightingPreset: LightingPreset = 'noon'
  const bakedState: BakedLightmapState = {
    supported: true,
    ready: false,
    enabled: true,
    intensity: 2.6,
    label: 'Blender Cycles 2K 光照烘焙展厅'
  }
  const bakedListeners = new Set<(state: BakedLightmapState) => void>()
  const emitBakedState = () => {
    const snap = { ...bakedState }
    for (const fn of bakedListeners) fn(snap)
  }

  const syncBakedVisibilityAndLighting = () => {
    const active = Boolean(bakedHall && bakedState.enabled)
    if (bakedHall) {
      bakedHall.group.visible = active
      bakedHall.setLightMapIntensity(bakedState.intensity)
    }
    proceduralHallShell.visible = !active
    // When Cycles Baked GI Hall is active, tone down flat interior real-time fill so baked shadows & wall washes shine!
    if (active) {
      if (lastLightingPreset === 'sunset') {
        hemiLight.intensity = 0.22
        sunLight.intensity = 0.95
        atriumSpot.intensity = 28
        westSpot.intensity = 20
        eastSpot.intensity = 20
        treasureSpot.intensity = 24
      } else {
        hemiLight.intensity = 0.28
        sunLight.intensity = 1.15
        atriumSpot.intensity = 22
        westSpot.intensity = 16
        eastSpot.intensity = 16
        treasureSpot.intensity = 18
      }
    }
  }

  const bakedLightmapController: BakedLightmapController = {
    getState: () => ({ ...bakedState }),
    onChange: (listener) => {
      bakedListeners.add(listener)
      listener({ ...bakedState })
      return () => {
        bakedListeners.delete(listener)
      }
    },
    setEnabled: (enabled) => {
      bakedState.enabled = enabled
      applyLighting(lastLightingPreset)
      syncBakedVisibilityAndLighting()
      emitBakedState()
    },
    setIntensity: (intensity) => {
      bakedState.intensity = intensity
      bakedHall?.setLightMapIntensity(intensity)
      emitBakedState()
    }
  }

  // Dedicated 1:1 world-scale PBR maps matching Blender UVMap (1 UV = 4m)
  const bakedTerrazzoPbr = track(createMuseumTerrazzoPbr(1, 1))
  const bakedSandstonePbr = track(createSandstoneFacadePbr(1, 1))
  const bakedBronzePbr = track(createBronzePatinaPbr(1, 1))
  const bakedGoldPbr = track(createHammeredGoldPbr(1, 1))

  const bakedPromise = loadBakedLightmapHall({
    glbUrl: '/models/baked/sanxingdui-hall.glb',
    lightMapUrl: '/models/baked/sanxingdui-hall-lightmap.webp',
    initialIntensity: bakedState.intensity,
    materialMap: {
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
  })
    .then((res) => {
      if (isDisposed) {
        res.dispose()
        return
      }
      bakedHall = res
      proceduralRoot.add(res.group)
      bakedState.ready = true
      syncBakedVisibilityAndLighting()
      emitBakedState()
    })
    .catch((err) => {
      console.warn('[SanxingduiScene] Baked Cycles hall unavailable, using procedural fallback:', err)
      bakedState.ready = false
      bakedState.enabled = false
      emitBakedState()
    })

  // ===== 17. Whole-Scene Optional GLB Override + Manifest Auto-Load =====
  const loadCustomGlb = async (url: string): Promise<boolean> => {
    if (!url || !url.trim()) return false
    const loader = new GLTFLoader()
    try {
      const gltf = await loader.loadAsync(url.trim())
      while (customModelContainer.children.length > 0) {
        customModelContainer.remove(customModelContainer.children[0])
      }
      const root = gltf.scene
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const maxDim = Math.max(size.x, size.y, size.z, 1)
      root.scale.setScalar(110 / maxDim)
      box.setFromObject(root)
      const center = box.getCenter(new THREE.Vector3())
      root.position.set(-center.x, -box.min.y, -center.z)
      customModelContainer.add(root)
      proceduralRoot.visible = false
      return true
    } catch (err) {
      console.warn('[VirtualTour] Failed to load custom Sanxingdui GLB, using procedural scene:', err)
      proceduralRoot.visible = true
      return false
    }
  }

  const manifestPromise = slotManager.loadFromManifest('SANXINGDUI_MUSEUM')
  const whenReady = Promise.allSettled([bakedPromise, manifestPromise]).then(() => undefined)

  // ===== 17. Per-frame Ambient Animations =====
  const update = (delta: number, elapsed: number) => {
    for (let i = 0; i < hotspots.length; i++) {
      const h = hotspots[i]
      h.group.position.y = h.baseY + Math.sin(elapsed * 2.2 + i * 1.1) * 0.36
      h.group.children[0].rotation.y = elapsed * 1.15 + i
    }
    sunWheel.rotation.z = elapsed * 0.25
    crownSun.rotation.y = elapsed * 0.9
    for (let i = 0; i < solarBirds.length; i++) {
      solarBirds[i].position.y += Math.sin(elapsed * 2.5 + i) * 0.0012
    }
    // Seamless water normal ripples & drifting sky clouds
    envRig.update(elapsed)
    waterNormalTex.offset.x = (waterNormalTex.offset.x + delta * 0.032) % 1
    waterNormalTex.offset.y = (waterNormalTex.offset.y - delta * 0.02) % 1

    // Gentle upward float on golden museum dust motes
    const posAttr = dustGeom.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < dustCount; i++) {
      posAttr.setY(i, dustBaseY[i] + Math.sin(elapsed * 0.55 + i * 0.7) * 0.45)
    }
    posAttr.needsUpdate = true
  }

  const dispose = () => {
    isDisposed = true
    bakedListeners.clear()
    bakedHall?.dispose()
    bakedHall = null
    slotManager.dispose()
    envRig.dispose()
    for (const d of disposables) {
      d.dispose()
    }
  }

  return {
    scene,
    worldBounds: { minX: -62, maxX: 62, minZ: -80, maxZ: 74 },
    spawnPoint: { x: 0, z: 24, yaw: 0, pitch: 0.1 },
    colliders,
    presets,
    hotspots,
    zones,
    slotController: slotManager,
    bakedLightmap: bakedLightmapController,
    whenReady,
    getGroundHeight,
    getZoneName,
    applyLighting,
    loadCustomGlb,
    loadCustomHdri: (url: string) => envRig.loadCustomHdri(url),
    update,
    dispose
  }
}
