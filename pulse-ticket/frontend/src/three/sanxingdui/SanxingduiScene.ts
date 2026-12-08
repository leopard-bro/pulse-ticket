import * as THREE from 'three'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'
import type { ColliderBox, LightingPreset, SceneBuildContext, VirtualSceneHandle } from '../types'
import { EnvironmentRig } from '../environment'
import { ModelSlotManager } from '../modelSlots'
import { createBakedLightmapSession } from '../shared/bakedController'
import { createCustomGlbLoader } from '../shared/customGlb'
import { DisposableTracker } from '../shared/disposables'
import { animateHotspotMarkers, buildHotspotMarkers } from '../shared/hotspots'
import { createVolumetricBeamMaterial } from '../textures/core'
import { createMuseumSignTexture } from '../textures/sanxingdui'
import {
  getSanxingduiGroundHeight,
  getSanxingduiZoneName,
  SANXINGDUI_HOTSPOT_THEME,
  SANXINGDUI_META,
  SANXINGDUI_PRESETS,
  SANXINGDUI_SPAWN_POINT,
  SANXINGDUI_WORLD_BOUNDS,
  SANXINGDUI_ZONES
} from './config'
import { createSanxingduiBakedMaterialMap, createSanxingduiMaterials } from './materials'

/**
 * High-Fidelity 3D Sanxingdui Museum & Ancient Shu Bronze Civilization Scene (三星堆博物馆):
 * - Studio+Sky Hybrid GPU PMREM IBL reflections for oxidized bronze, hammered gold & obsidian terrazzo
 * - Procedural PBR Normal/Roughness maps + Animated Mirror Reflecting Pools + Volumetric Tyndall Shafts
 * - Every Hero Relic registered as an auto-aligned `.glb` replacement slot (Draco-enabled)
 */
export function createSanxingduiScene(
  hotspotData: VirtualTourHotspotVO[],
  context?: SceneBuildContext
): VirtualSceneHandle {
  const scene = new THREE.Scene()
  const tracker = new DisposableTracker()
  const track = <T extends { dispose: () => void }>(obj: T): T => tracker.track(obj)

  // ===== 1. Physical Sky + Museum Gallery Hybrid IBL + GLB Slot Manager =====
  const envRig = new EnvironmentRig(scene, context?.renderer ?? null, 'museum-hybrid')
  const slotManager = new ModelSlotManager()

  // ===== 2. Procedural PBR Material Library =====
  const {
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
  } = createSanxingduiMaterials(tracker)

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

  const eyeFacadeFallback = new THREE.Group()
  eyeFacadeFallback.name = 'EyeFacadeProceduralFallback'
  proceduralRoot.add(eyeFacadeFallback)

  const leftMound = new THREE.Group()
  leftMound.position.set(-28, 0, 34)
  eyeFacadeFallback.add(leftMound)
  addContactShadow(leftMound, 36, 15, 0, 0, 0, 0.5)
  const leftWall = addBox(leftMound, 32, 13.5, 11, 0, 6.75, 0, matSandstone)
  leftWall.rotation.z = 0.08
  const leftBronzeCap = addBox(leftMound, 33.5, 1.4, 12.2, -0.5, 13.8, 0, matBronzePatina)
  leftBronzeCap.rotation.z = 0.12

  const rightMound = new THREE.Group()
  rightMound.position.set(28, 0, 34)
  eyeFacadeFallback.add(rightMound)
  addContactShadow(rightMound, 36, 15, 0, 0, 0, 0.5)
  const rightWall = addBox(rightMound, 32, 13.5, 11, 0, 6.75, 0, matSandstone)
  rightWall.rotation.z = -0.08
  const rightBronzeCap = addBox(rightMound, 33.5, 1.4, 12.2, 0.5, 13.8, 0, matBronzePatina)
  rightBronzeCap.rotation.z = -0.12

  addBox(eyeFacadeFallback, 26, 2.6, 13, 0, 12.6, 36.5, matBronzePatina)
  addBox(eyeFacadeFallback, 27.2, 0.55, 13.6, 0, 14.1, 36.5, matGoldRelic, false)
  const eyeRing = new THREE.Mesh(track(new THREE.TorusGeometry(2.6, 0.32, 16, 40)), matGoldRelic)
  eyeRing.position.set(0, 12.6, 43.2)
  eyeRing.scale.set(2.1, 0.65, 1)
  eyeFacadeFallback.add(eyeRing)
  const eyePupil = new THREE.Mesh(track(new THREE.SphereGeometry(1.15, 20, 16)), matAccentGlow)
  eyePupil.position.set(0, 12.6, 42.9)
  eyePupil.scale.set(1.2, 0.9, 0.45)
  eyeFacadeFallback.add(eyePupil)

  addSignboard(eyeFacadeFallback, '三星堆博物馆', 'SANXINGDUI MUSEUM · 古蜀青铜文明', 0, 8.6, 42.8, 7.6, 2.2)

  slotManager.registerSlot(
    {
      id: 'eye-facade',
      label: '堆列三星 · 古蜀之眼门厅立面',
      category: 'landmark',
      defaultPath: '/models/sanxingdui/eye-facade.glb',
      anchor: { x: 0, y: -1.21, z: 36.7 },
      targetHeight: 17.36,
      maxFootprint: 89.0,
      rotationY: 0,
      recommendedSource: 'Blender 精雕三星堆新馆青铜幕墙与古蜀之眼门厅',
      promptHint: 'Sanxingdui Museum New Hall architectural facade with three slanted sandstone and oxidized bronze louver volumes and cantilevered Eye of Ancient Shu glass window'
    },
    proceduralRoot,
    eyeFacadeFallback
  )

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
      anchor: { x: 0, y: 0.68, z: 0 },
      targetHeight: 12.02,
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
      targetHeight: 8.19,
      maxFootprint: 4.8,
      rotationY: Math.PI / 3.5,
      recommendedSource: '混元3D / Tripo 图生3D 或 Sketchfab 扫描件',
      promptHint: 'Sanxingdui Bronze Standing Figure statue, ancient Chinese Shu king wearing ornate ceremonial robes and tall crown with oversized ring-forming hands, oxidized bronze patina museum 3D scan'
    },
    westGroup,
    standingFigureFallback
  )

  // Flanking bronze human heads with gold masks (戴金面罩青铜人头像 — Replaceable GLB Slots!)
  for (const hz of [-11, 11]) {
    addContactShadow(westShellProc, 3.2, 3.2, -1.5, 0, hz, 0.45)
    addBox(westShellProc, 2.2, 1.8, 2.2, -1.5, 0.9, hz, matObsidian)
    const headFallback = new THREE.Group()
    westGroup.add(headFallback)
    const headBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 1.25, 0.85)), matBronzePatina)
    headBase.position.set(-1.5, 2.45, hz)
    headBase.castShadow = true
    headFallback.add(headBase)
    addBox(headFallback, 0.14, 0.95, 0.88, -1.04, 2.5, hz, matGoldRelic, false)

    slotManager.registerSlot(
      {
        id: hz < 0 ? 'gold-mask-head-north' : 'gold-mask-head-south',
        label: hz < 0 ? '戴金面罩青铜人头像（北）' : '戴金面罩青铜人头像（南）',
        category: 'relic',
        defaultPath: '/models/sanxingdui/gold-mask-head.glb',
        anchor: { x: -1.5, y: 1.82, z: hz },
        targetHeight: 1.85,
        maxFootprint: 1.5,
        rotationY: Math.PI / 2,
        recommendedSource: 'Blender 精雕平顶长颈戴金面罩青铜人头像',
        promptHint: 'Sanxingdui Shang Dynasty bronze human head statue with flat crown, back hair braid and hammered 24K gold mask foil'
      },
      westGroup,
      headFallback
    )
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
      targetHeight: 6.17,
      maxFootprint: 8.0,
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

  const pitRelicsFallback = new THREE.Group()
  pitRelicsFallback.name = 'SacrificialPitRelicsFallback'
  proceduralRoot.add(pitRelicsFallback)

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
      pitRelicsFallback.add(tusk)
    }
    const bronzeZun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.42, 1.1, 14)), matBronzePatina)
    bronzeZun.position.set(pitX - 2.2, 0.55, -63.5)
    bronzeZun.rotation.z = 0.45
    pitRelicsFallback.add(bronzeZun)
    addBox(pitRelicsFallback, 0.95, 0.95, 0.95, pitX + 2.6, 0.48, -67.5, matJade)
  }

  slotManager.registerSlot(
    {
      id: 'sacrificial-pit-relics',
      label: '祭祀坑出土象牙、青铜大口尊与玉器群',
      category: 'prop',
      defaultPath: '/models/sanxingdui/sacrificial-pit-relics.glb',
      anchor: { x: 0, y: 0.0, z: -66 },
      targetHeight: 2.41,
      maxFootprint: 26.5,
      rotationY: 0,
      recommendedSource: 'Blender 精雕祭祀坑交错象牙群、商代青铜大口尊与玉琮牙璋',
      promptHint: 'Sanxingdui sacrificial archaeological pits filled with crisscrossing ancient ivory tusks, excavated Shang bronze DaKouZun vessels, gold mask fragments and jade Cong'
    },
    proceduralRoot,
    pitRelicsFallback
  )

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
  const hotspots = buildHotspotMarkers(scene, hotspotData, tracker, SANXINGDUI_HOTSPOT_THEME)

  // ===== 14. Physical Sky + Hybrid Gallery IBL Lighting Switcher =====
  let lastLightingPreset: LightingPreset = 'noon'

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

    bakedSession.sync()
  }

  // ===== 15. Blender Cycles Dual-UV Baked GI Hall Integration =====
  const bakedSession = createBakedLightmapSession({
    label: 'Blender Cycles 2K 光照烘焙展厅',
    glbUrl: '/models/baked/sanxingdui-hall.glb',
    lightMapUrl: '/models/baked/sanxingdui-hall-lightmap.webp',
    initialIntensity: 2.6,
    materialMap: createSanxingduiBakedMaterialMap(tracker),
    mountTarget: proceduralRoot,
    proceduralShell: proceduralHallShell,
    logTag: 'SanxingduiScene',
    onSyncActiveLighting: (active) => {
      if (!active) return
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
    },
    onReapplyLighting: () => applyLighting(lastLightingPreset)
  })

  // ===== 16. Whole-Scene Optional GLB Override + Manifest Auto-Load =====
  const loadCustomGlb = createCustomGlbLoader({
    customContainer: customModelContainer,
    proceduralRoot,
    targetSpan: 110,
    logLabel: 'Sanxingdui'
  })

  const manifestPromise = slotManager.loadFromManifest('SANXINGDUI_MUSEUM')
  const whenReady = Promise.allSettled([bakedSession.readyPromise, manifestPromise]).then(() => undefined)

  // ===== 17. Per-frame Ambient Animations =====
  const update = (delta: number, elapsed: number) => {
    animateHotspotMarkers(hotspots, elapsed, 2.2, 0.36, 1.1, 1.15)
    sunWheel.rotation.z = elapsed * 0.25
    crownSun.rotation.y = elapsed * 0.9
    for (let i = 0; i < solarBirds.length; i++) {
      solarBirds[i].position.y += Math.sin(elapsed * 2.5 + i) * 0.0012
    }
    envRig.update(elapsed)
    waterNormalTex.offset.x = (waterNormalTex.offset.x + delta * 0.032) % 1
    waterNormalTex.offset.y = (waterNormalTex.offset.y - delta * 0.02) % 1

    const posAttr = dustGeom.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < dustCount; i++) {
      posAttr.setY(i, dustBaseY[i] + Math.sin(elapsed * 0.55 + i * 0.7) * 0.45)
    }
    posAttr.needsUpdate = true
  }

  const dispose = () => {
    bakedSession.dispose()
    slotManager.dispose()
    envRig.dispose()
    tracker.disposeAll()
  }

  return {
    scene,
    meta: SANXINGDUI_META,
    worldBounds: SANXINGDUI_WORLD_BOUNDS,
    spawnPoint: SANXINGDUI_SPAWN_POINT,
    colliders,
    presets: SANXINGDUI_PRESETS,
    hotspots,
    zones: SANXINGDUI_ZONES,
    slotController: slotManager,
    bakedLightmap: bakedSession.controller,
    whenReady,
    getGroundHeight: getSanxingduiGroundHeight,
    getZoneName: getSanxingduiZoneName,
    applyLighting,
    loadCustomGlb,
    loadCustomHdri: (url: string) => envRig.loadCustomHdri(url),
    update,
    dispose
  }
}
