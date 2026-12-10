import * as THREE from 'three'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'
import type { ColliderBox, LightingPreset, SceneBuildContext, VirtualSceneHandle } from '../types'
import { EnvironmentRig } from '../environment'
import { ModelSlotManager } from '../modelSlots'
import { createCustomGlbLoader } from '../shared/customGlb'
import { DisposableTracker } from '../shared/disposables'
import { animateHotspotMarkers, buildHotspotMarkers } from '../shared/hotspots'
import { createVolumetricBeamMaterial } from '../textures/core'
import {
  getNationalGroundHeight,
  getNationalZoneName,
  NATIONAL_HOTSPOT_THEME,
  NATIONAL_META,
  NATIONAL_PRESETS,
  NATIONAL_SPAWN_POINT,
  NATIONAL_WORLD_BOUNDS,
  NATIONAL_ZONES
} from './config'
import { createNationalMaterials, createNationalSignTexture } from './materials'

/**
 * High-Fidelity 3D National Museum of China Scene (中国国家博物馆 · 古代中国文明殿堂):
 * - Monumental warm granite classical colonnade + crimson-gold Chinese coffered skylight ceiling
 * - Hybrid Studio+Sky GPU PMREM IBL + warm museum spotlights + volumetric skylight shafts
 * - All 7 hero Blender-sculpted assets (Colonnade, Houmuwu Ding, Four-Ram Zun, Storyteller Figurine,
 *   Empress Xiaoduan's Phoenix Crown, Yangshao Eagle Tripod, Hongshan Jade Dragon) loaded via Draco GLB slots
 */
export function createNationalMuseumScene(
  hotspotData: VirtualTourHotspotVO[],
  context?: SceneBuildContext
): VirtualSceneHandle {
  const scene = new THREE.Scene()
  const tracker = new DisposableTracker()
  const track = <T extends { dispose: () => void }>(obj: T): T => tracker.track(obj)

  // ===== 1. Hybrid Physical Sky + Monumental Museum IBL + Model Slot Manager =====
  const envRig = new EnvironmentRig(scene, context?.renderer ?? null, 'museum-hybrid')
  const slotManager = new ModelSlotManager()

  // ===== 2. Procedural PBR Material Library =====
  const {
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
  } = createNationalMaterials(tracker)

  const proceduralRoot = new THREE.Group()
  proceduralRoot.name = 'NationalMuseumProceduralRoot'
  scene.add(proceduralRoot)

  const customModelContainer = new THREE.Group()
  customModelContainer.name = 'CustomGlbModelContainer'
  scene.add(customModelContainer)

  const colliders: ColliderBox[] = []
  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, maxY = 20, label?: string) => {
    colliders.push({ minX, maxX, minZ, maxZ, maxY, label })
  }

  // ===== 3. Lighting Rig (Physical Daylight + Warm National Hall Gallery Spotlights) =====
  const hemiLight = new THREE.HemisphereLight(0xf6ecd8, 0x6f5d4e, 0.62)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff5e2, 2.05)
  sunLight.position.set(78, 118, 72)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 10
  sunLight.shadow.camera.far = 320
  sunLight.shadow.camera.left = -100
  sunLight.shadow.camera.right = 100
  sunLight.shadow.camera.top = 100
  sunLight.shadow.camera.bottom = -100
  sunLight.shadow.bias = -0.00035
  sunLight.shadow.normalBias = 0.045
  scene.add(sunLight)

  const dingSpot = new THREE.PointLight(0xffe0a0, 44, 42, 1.4)
  dingSpot.position.set(0, 14.2, 4)
  scene.add(dingSpot)

  const westSpot = new THREE.PointLight(0xffdfb0, 32, 32, 1.45)
  westSpot.position.set(-24, 11.4, -4)
  scene.add(westSpot)

  const eastSpot = new THREE.PointLight(0xffd7a4, 32, 32, 1.45)
  eastSpot.position.set(24, 11.4, -4)
  scene.add(eastSpot)

  const northSpot = new THREE.PointLight(0xffe4a8, 42, 36, 1.4)
  northSpot.position.set(0, 11.8, -30)
  scene.add(northSpot)

  const beamMatGold = track(createVolumetricBeamMaterial(0xffe2a2, 0.11))
  const beamMatWarm = track(createVolumetricBeamMaterial(0xf7c982, 0.09))

  const addVolumetricBeam = (
    x: number,
    yCenter: number,
    z: number,
    topR: number,
    bottomR: number,
    height: number,
    mat: THREE.ShaderMaterial
  ) => {
    const geom = track(new THREE.CylinderGeometry(topR, bottomR, height, 28, 1, true))
    const mesh = new THREE.Mesh(geom, mat)
    mesh.position.set(x, yCenter, z)
    proceduralRoot.add(mesh)
    return mesh
  }

  scene.fog = new THREE.FogExp2(0xe2ddd4, 0.0016)

  // ===== Helper Builders =====
  const contactShadowGeom = track(new THREE.PlaneGeometry(1, 1))
  const addContactShadow = (parent: THREE.Object3D, w: number, d: number, x: number, y: number, z: number, opacity = 0.45) => {
    const mat = opacity === 0.45 ? matContactShadow : track(matContactShadow.clone())
    if (opacity !== 0.45) mat.opacity = opacity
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

  const addGlassVitrine = (parent: THREE.Object3D, w: number, h: number, d: number, yCenter: number) => {
    addBox(parent, w, h, d, 0, yCenter, 0, matGlass, false, false)
    const mullionGeom = track(new THREE.BoxGeometry(0.06, h, 0.06))
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const mullion = new THREE.Mesh(mullionGeom, matBronzeTrim)
        mullion.position.set((sx * w) / 2, yCenter, (sz * d) / 2)
        parent.add(mullion)
      }
    }
    addBox(parent, w + 0.14, 0.1, d + 0.14, 0, yCenter + h / 2 + 0.05, 0, matImperialGold, false)
  }

  const addSignboard = (
    parent: THREE.Object3D,
    title: string,
    subtitle: string,
    x: number,
    y: number,
    z: number,
    w = 5.4,
    h = 1.6,
    rotY = 0
  ) => {
    const tex = track(createNationalSignTexture(title, subtitle))
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.28, envMapIntensity: 1.0 }))
    const sign = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.22)), mat)
    sign.position.set(x, y, z)
    sign.rotation.y = rotY
    parent.add(sign)
  }

  // ===== 4. Chang'an Avenue Ceremonial Plaza, Trees & Grand Steps =====
  const outerBackdrop = new THREE.Mesh(
    track(new THREE.PlaneGeometry(920, 920)),
    track(new THREE.MeshStandardMaterial({ color: 0x626b5c, roughness: 0.95, envMapIntensity: 0.25 }))
  )
  outerBackdrop.rotation.x = -Math.PI / 2
  outerBackdrop.position.set(0, -0.18, 0)
  outerBackdrop.receiveShadow = true
  proceduralRoot.add(outerBackdrop)

  // Ceremonial Granite Plaza
  addBox(proceduralRoot, 128, 0.24, 54, 0, -0.06, 56, matPlazaStone, false, true)
  // Central red-granite ceremonial carpet avenue leading up the grand steps
  addBox(proceduralRoot, 14, 0.28, 34, 0, -0.03, 58, matCrimsonHall, false, true)
  addBox(proceduralRoot, 0.4, 0.3, 34, -7.2, -0.02, 58, matImperialGold, false)
  addBox(proceduralRoot, 0.4, 0.3, 34, 7.2, -0.02, 58, matImperialGold, false)

  // Flanking Ceremonial Marble Planter Parterres & Evergreen Cypresses
  for (const side of [-1, 1]) {
    const fx = side * 34
    addBox(proceduralRoot, 32, 0.65, 14, fx, 0.32, 56, matWhiteMarble, true, true)
    addBox(proceduralRoot, 30.2, 0.72, 12.2, fx, 0.38, 56, matCypress, false, true)
    addCollider(fx - 16.2, fx + 16.2, 48.8, 63.2, 5, '国博礼仪花坛')
  }

  const trunkGeom = track(new THREE.CylinderGeometry(0.36, 0.5, 3.4, 8))
  const crown1Geom = track(new THREE.ConeGeometry(2.6, 4.8, 10))
  const crown2Geom = track(new THREE.ConeGeometry(1.8, 3.8, 10))
  for (const [tx, tz] of [
    [-54, 52], [-54, 24], [-54, -8], [-54, -36],
    [54, 52], [54, 24], [54, -8], [54, -36]
  ] as Array<[number, number]>) {
    addContactShadow(proceduralRoot, 5.5, 5.5, tx, -0.04, tz, 0.35)
    const trunk = new THREE.Mesh(trunkGeom, matTrunk)
    trunk.position.set(tx, 1.7, tz)
    trunk.castShadow = true
    proceduralRoot.add(trunk)
    const c1 = new THREE.Mesh(crown1Geom, matCypress)
    c1.position.set(tx, 5.0, tz)
    c1.castShadow = true
    proceduralRoot.add(c1)
    const c2 = new THREE.Mesh(crown2Geom, matCypress)
    c2.position.set(tx, 7.6, tz)
    c2.castShadow = true
    proceduralRoot.add(c2)
  }

  // Grand Granite Approach Steps (z = 45 -> 38.5, y = 0 -> 1.4m)
  for (let i = 0; i < 7; i++) {
    const sh = (i + 1) * 0.2
    addBox(proceduralRoot, 26, sh, 1.0, 0, sh / 2, 44.8 - i * 0.92, matWhiteMarble, true, true)
  }

  // ===== 5. Grand Colonnade Facade (Replaceable Blender GLB Slot `nmc-colonnade`) & Monumental Hall Shell =====
  const colonnadeFallback = new THREE.Group()
  colonnadeFallback.name = 'NMCColonnadeFallback'
  proceduralRoot.add(colonnadeFallback)
  for (const cx of [-36, -28, -20, -12, 12, 20, 28, 36]) {
    addBox(colonnadeFallback, 1.9, 13.4, 1.9, cx, 8.1, 36, matWarmGranite)
  }
  addBox(colonnadeFallback, 84, 3.4, 10, 0, 16.5, 36, matWarmGranite)
  addBox(colonnadeFallback, 84.5, 0.7, 10.6, 0, 18.4, 36, matImperialGold, false)
  addSignboard(colonnadeFallback, '中国国家博物馆', 'NATIONAL MUSEUM OF CHINA', 0, 13.6, 41.2, 12.5, 3.1)

  slotManager.registerSlot(
    {
      id: 'nmc-colonnade',
      label: '国博巍峨巨柱门廊',
      category: 'landmark',
      defaultPath: '/models/national/nmc-colonnade.glb',
      anchor: { x: 0, y: 1.4, z: 35.62 },
      targetHeight: 18.83,
      maxFootprint: 87.0,
      rotationY: 0,
      recommendedSource: 'Blender 精雕国博十巨柱花岗岩门廊与斗拱挑檐',
      promptHint: 'National Museum of China monumental warm granite ten-column colonnade facade with crimson-gold Chinese frieze and gilded entrance plaque'
    },
    proceduralRoot,
    colonnadeFallback
  )

  // Grand Atrium Polished Marble Floor (y = 1.4m)
  addBox(proceduralRoot, 86, 1.4, 84, 0, 0.7, -3, matGrandFloor, false, true)
  // Subtle crimson-gold central aisle floor inlay
  addBox(proceduralRoot, 9.2, 0.04, 62, 0, 1.42, 4, matCrimsonHall, false, true)
  addBox(proceduralRoot, 0.25, 0.05, 62, -4.75, 1.42, 4, matImperialGold, false)
  addBox(proceduralRoot, 0.25, 0.05, 62, 4.75, 1.42, 4, matImperialGold, false)

  // Perimeter Monumental Granite Gallery Walls & Warm Floor Cove Lighting
  addBox(proceduralRoot, 2.8, 15.2, 78, -42, 9.0, -4, matWarmGranite)
  addBox(proceduralRoot, 2.8, 15.2, 78, 42, 9.0, -4, matWarmGranite)
  addBox(proceduralRoot, 86.8, 15.2, 2.8, 0, 9.0, -43, matWarmGranite)
  // Crimson imperial accent wainscots along inner walls
  addBox(proceduralRoot, 0.35, 3.6, 74, -40.4, 3.2, -4, matCrimsonHall, false, true)
  addBox(proceduralRoot, 0.35, 3.6, 74, 40.4, 3.2, -4, matCrimsonHall, false, true)
  addBox(proceduralRoot, 81.2, 4.2, 0.35, 0, 4.7, -41.4, matCrimsonHall, false, true)
  // Warm architectural floor cove light strips
  addBox(proceduralRoot, 0.16, 0.14, 72, -40.2, 1.48, -4, matWarmGlow, false, false)
  addBox(proceduralRoot, 0.16, 0.14, 72, 40.2, 1.48, -4, matWarmGlow, false, false)

  // Interior Symmetrical Square Granite Colonnette Pillars
  for (const pz of [22, 6, -10, -26]) {
    for (const side of [-1, 1]) {
      const px = side * 34.5
      addBox(proceduralRoot, 1.65, 14.8, 1.65, px, 8.8, pz, matWarmGranite)
      addBox(proceduralRoot, 2.0, 0.45, 2.0, px, 1.62, pz, matWhiteMarble, false)
      addBox(proceduralRoot, 2.0, 0.45, 2.0, px, 15.9, pz, matImperialGold, false)
    }
  }

  // Iconic Crimson-and-Gold Chinese Coffered Skylight Ceiling (藻井天窗格栅吊顶, y = 16.4m)
  for (let tz = -38; tz <= 28; tz += 11) {
    addBox(proceduralRoot, 84, 0.65, 0.85, 0, 16.4, tz, matCrimsonHall, false)
    addBox(proceduralRoot, 84, 0.14, 0.92, 0, 16.05, tz, matImperialGold, false)
  }
  for (const tx of [-32, -16, 0, 16, 32]) {
    addBox(proceduralRoot, 0.85, 0.65, 76, tx, 16.4, -4, matCrimsonHall, false)
    addBox(proceduralRoot, 0.92, 0.14, 76, tx, 16.05, -4, matImperialGold, false)
  }
  const skylightRoof = new THREE.Mesh(track(new THREE.PlaneGeometry(82, 74)), matSkylight)
  skylightRoof.rotation.x = Math.PI / 2
  skylightRoof.position.set(0, 16.75, -4)
  proceduralRoot.add(skylightRoof)

  // Exterior Roof Parapet Rim
  addBox(proceduralRoot, 87.2, 1.1, 3.2, 0, 17.2, -43, matWarmGranite, false)
  addBox(proceduralRoot, 3.2, 1.1, 79, -42, 17.2, -4, matWarmGranite, false)
  addBox(proceduralRoot, 3.2, 1.1, 79, 42, 17.2, -4, matWarmGranite, false)

  // Hall & Colonnade Colliders (leaves generous 20m wide central portal open!)
  addCollider(-44, -10.0, 31.5, 40.5, 20, '国博门廊西柱列')
  addCollider(10.0, 44, 31.5, 40.5, 20, '国博门廊东柱列')
  addCollider(-44, -40.2, -44, 38, 20, '国博西外墙')
  addCollider(40.2, 44, -44, 38, 20, '国博东外墙')
  addCollider(-44, 44, -44.5, -41.0, 20, '国博北外墙')

  // ===== 6. Center Atrium Hero: 后母戊鼎 (`houmuwu-ding`) =====
  const dingGroup = new THREE.Group()
  dingGroup.name = 'HoumuwuDingExhibit'
  dingGroup.position.set(0, 1.4, 2)
  proceduralRoot.add(dingGroup)

  addContactShadow(dingGroup, 10.6, 8.8, 0, 0, 0, 0.54)
  addBox(dingGroup, 8.6, 0.45, 6.8, 0, 0.225, 0, matWhiteMarble)
  addBox(dingGroup, 7.6, 0.85, 5.8, 0, 0.875, 0, matDarkPedestal)
  addBox(dingGroup, 7.8, 0.12, 6.0, 0, 1.32, 0, matImperialGold, false)
  // Low frameless protective glass fence around central Houmuwu Ding dais
  addBox(dingGroup, 8.2, 0.95, 0.08, 0, 0.92, 3.15, matGlass, false, false)
  addBox(dingGroup, 8.2, 0.95, 0.08, 0, 0.92, -3.15, matGlass, false, false)
  addBox(dingGroup, 0.08, 0.95, 6.3, -4.1, 0.92, 0, matGlass, false, false)
  addBox(dingGroup, 0.08, 0.95, 6.3, 4.1, 0.92, 0, matGlass, false, false)
  addBox(dingGroup, 8.3, 0.07, 0.1, 0, 1.42, 3.15, matImperialGold, false)
  addBox(dingGroup, 8.3, 0.07, 0.1, 0, 1.42, -3.15, matImperialGold, false)
  addVolumetricBeam(0, 9.2, 2, 2.4, 6.4, 13.8, beamMatGold)

  const dingFallback = new THREE.Group()
  dingGroup.add(dingFallback)
  addBox(dingFallback, 2.8, 1.8, 1.9, 0, 3.6, 0, matFallbackBronze)
  for (const lx of [-1.0, 1.0]) {
    for (const lz of [-0.65, 0.65]) {
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.26, 1.6, 14)), matFallbackBronze)
      leg.position.set(lx, 2.1, lz)
      dingFallback.add(leg)
    }
  }

  slotManager.registerSlot(
    {
      id: 'houmuwu-ding',
      label: '后母戊鼎',
      category: 'relic',
      defaultPath: '/models/national/houmuwu-ding.glb',
      anchor: { x: 0, y: 1.34, z: 0 },
      targetHeight: 4.42,
      maxFootprint: 3.3,
      rotationY: 0,
      recommendedSource: 'Blender 精雕商代后母戊鼎（饕餮乳钉方腹、立耳四足）',
      promptHint: 'Houmuwu Ding ancient Chinese Shang bronze rectangular cauldron with Taotie masks, nipple boss borders, flanges, upright handles and four pillar legs'
    },
    dingGroup,
    dingFallback
  )
  addCollider(-4.6, 4.6, -1.6, 5.6, 10, '后母戊鼎展台')

  // ===== 7. West Gallery: 四羊方尊 (`four-ram-zun`) =====
  const westGroup = new THREE.Group()
  westGroup.name = 'FourRamZunGallery'
  westGroup.position.set(-24, 1.4, -6)
  proceduralRoot.add(westGroup)

  addContactShadow(westGroup, 8.8, 8.8, 0, 0, 0, 0.52)
  addBox(westGroup, 6.8, 1.4, 6.8, 0, 0.7, 0, matDarkPedestal)
  addBox(westGroup, 7.0, 0.12, 7.0, 0, 1.42, 0, matImperialGold, false)
  addBox(westGroup, 1.1, 9.4, 13.5, -7.2, 4.7, 0, matCrimsonHall)
  addBox(westGroup, 1.2, 0.22, 13.7, -7.2, 9.45, 0, matImperialGold, false)
  addSignboard(westGroup, '四羊方尊', '商代青铜铸造巅峰 · 湖南宁乡出土', -6.5, 7.6, 0, 5.2, 1.5, Math.PI / 2)
  addVolumetricBeam(-24, 9.0, -6, 1.8, 4.5, 13.2, beamMatWarm)

  const zunFallback = new THREE.Group()
  westGroup.add(zunFallback)
  addBox(zunFallback, 2.2, 3.6, 2.2, 0, 3.2, 0, matFallbackBronze)

  slotManager.registerSlot(
    {
      id: 'four-ram-zun',
      label: '四羊方尊',
      category: 'relic',
      defaultPath: '/models/national/four-ram-zun.glb',
      anchor: { x: 0, y: 1.44, z: 0 },
      targetHeight: 4.12,
      maxFootprint: 3.6,
      rotationY: Math.PI / 4,
      recommendedSource: 'Blender 精雕商代四羊方尊（四隅立体卷角大公羊）',
      promptHint: 'Four-Ram Square Zun Shang Dynasty Chinese bronze wine vessel with flaring trumpet neck and four sculpted rams with curled horns at corners'
    },
    westGroup,
    zunFallback
  )
  addCollider(-32.2, -19.8, -13.5, 1.5, 12, '四羊方尊展台')

  // ===== 8. East Gallery: 击鼓说唱俑 (`storyteller-figurine`) =====
  const eastGroup = new THREE.Group()
  eastGroup.name = 'StorytellerFigurineGallery'
  eastGroup.position.set(24, 1.4, -6)
  proceduralRoot.add(eastGroup)

  addContactShadow(eastGroup, 8.8, 8.8, 0, 0, 0, 0.52)
  addBox(eastGroup, 6.8, 1.4, 6.8, 0, 0.7, 0, matDarkPedestal)
  addBox(eastGroup, 7.0, 0.12, 7.0, 0, 1.42, 0, matImperialGold, false)
  addBox(eastGroup, 1.1, 9.4, 13.5, 7.2, 4.7, 0, matCrimsonHall)
  addBox(eastGroup, 1.2, 0.22, 13.7, 7.2, 9.45, 0, matImperialGold, false)
  addSignboard(eastGroup, '击鼓说唱俑', '东汉陶塑杰作 · 中华第一笑俑', 6.5, 7.6, 0, 5.2, 1.5, -Math.PI / 2)
  addVolumetricBeam(24, 9.0, -6, 1.8, 4.5, 13.2, beamMatWarm)

  const stFallback = new THREE.Group()
  eastGroup.add(stFallback)
  const stBody = new THREE.Mesh(track(new THREE.SphereGeometry(1.1, 14, 12)), matWarmGranite)
  stBody.position.set(0, 2.8, 0)
  stFallback.add(stBody)

  slotManager.registerSlot(
    {
      id: 'storyteller-figurine',
      label: '击鼓说唱俑',
      category: 'relic',
      defaultPath: '/models/national/storyteller-figurine.glb',
      anchor: { x: 0, y: 1.44, z: 0 },
      targetHeight: 3.62,
      maxFootprint: 3.2,
      rotationY: -Math.PI / 3.2,
      recommendedSource: 'Blender 精雕东汉击鼓说唱俑',
      promptHint: 'Eastern Han Dynasty Beating-Drum Storyteller terracotta figurine holding flat drum and drumstick with raised foot and laughing face'
    },
    eastGroup,
    stFallback
  )
  addCollider(19.8, 32.2, -13.5, 1.5, 12, '击鼓说唱俑展台')

  // ===== 9. North Ancient China Treasure Dais: 凤冠 · 陶鹰鼎 · 红山玉龙 =====
  addBox(proceduralRoot, 29, 1.2, 14, 0, 2.0, -32.5, matWhiteMarble, true, true)
  addBox(proceduralRoot, 29.4, 0.12, 14.4, 0, 2.62, -32.5, matImperialGold, false)
  for (let i = 0; i < 6; i++) {
    const sh = (i + 1) * 0.2
    addBox(proceduralRoot, 16, sh, 0.78, 0, 1.4 + sh / 2, -21.0 - i * 0.72, matWhiteMarble, true, true)
  }
  addSignboard(proceduralRoot, '古代中国珍宝殿堂', '明代九龙九凤冠 · 仰韶陶鹰鼎 · 红山中华第一龙', 0, 11.4, -41.0, 9.2, 2.2)
  addVolumetricBeam(0, 9.8, -32, 2.8, 6.8, 12.6, beamMatGold)

  // (A) West Vitrine: Empress Xiaoduan's Phoenix Crown (孝端皇后九龙九凤冠)
  const crownPed = new THREE.Group()
  crownPed.position.set(-9, 2.6, -32)
  proceduralRoot.add(crownPed)
  addContactShadow(crownPed, 4.6, 4.4, 0, 0, 0, 0.45)
  addBox(crownPed, 3.6, 1.4, 3.2, 0, 0.7, 0, matDarkPedestal)
  addGlassVitrine(crownPed, 3.4, 3.3, 3.0, 3.05)

  const crownFallback = new THREE.Group()
  crownPed.add(crownFallback)
  const crownDome = new THREE.Mesh(track(new THREE.SphereGeometry(0.8, 16, 12)), matImperialGold)
  crownDome.position.set(0, 2.4, 0)
  crownFallback.add(crownDome)

  slotManager.registerSlot(
    {
      id: 'phoenix-crown',
      label: '孝端皇后九龙九凤冠',
      category: 'relic',
      defaultPath: '/models/national/phoenix-crown.glb',
      anchor: { x: 0, y: 1.42, z: 0 },
      targetHeight: 2.25,
      maxFootprint: 2.65,
      rotationY: 0,
      recommendedSource: 'Blender 精雕明代点翠九龙九凤冠',
      promptHint: 'Ming Dynasty Empress Xiaoduan Nine-Dragon Nine-Phoenix Crown with kingfisher blue Diancui feathers, filigree gold dragons, pearls, rubies and six wing fans'
    },
    crownPed,
    crownFallback
  )

  // (B) Center Vitrine: Yangshao Eagle-Shaped Pottery Tripod (仰韶文化陶鹰鼎)
  const eaglePed = new THREE.Group()
  eaglePed.position.set(0, 2.6, -32)
  proceduralRoot.add(eaglePed)
  addContactShadow(eaglePed, 4.4, 4.2, 0, 0, 0, 0.45)
  addBox(eaglePed, 3.4, 1.4, 3.2, 0, 0.7, 0, matDarkPedestal)
  addGlassVitrine(eaglePed, 3.2, 3.3, 3.0, 3.05)

  const eagleFallback = new THREE.Group()
  eaglePed.add(eagleFallback)
  const eagleBody = new THREE.Mesh(track(new THREE.SphereGeometry(0.8, 14, 12)), matBronzeTrim)
  eagleBody.position.set(0, 2.4, 0)
  eagleFallback.add(eagleBody)

  slotManager.registerSlot(
    {
      id: 'eagle-tripod',
      label: '仰韶文化陶鹰鼎',
      category: 'relic',
      defaultPath: '/models/national/eagle-tripod.glb',
      anchor: { x: 0, y: 1.42, z: 0 },
      targetHeight: 2.31,
      maxFootprint: 2.0,
      rotationY: 0,
      recommendedSource: 'Blender 精雕仰韶文化黑灰陶鹰鼎',
      promptHint: 'Neolithic Yangshao culture Eagle-Shaped Pottery Tripod vessel, dark burnished clay standing eagle with hooked beak and three tripod legs'
    },
    eaglePed,
    eagleFallback
  )

  // (C) East Vitrine: Hongshan C-Shaped Jade Dragon (红山文化“中华第一龙”)
  const jadePed = new THREE.Group()
  jadePed.position.set(9, 2.6, -32)
  proceduralRoot.add(jadePed)
  addContactShadow(jadePed, 4.4, 4.2, 0, 0, 0, 0.45)
  addBox(jadePed, 3.4, 1.4, 3.2, 0, 0.7, 0, matDarkPedestal)
  addGlassVitrine(jadePed, 3.2, 3.3, 3.0, 3.05)

  const jadeFallback = new THREE.Group()
  jadePed.add(jadeFallback)
  const jadeRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.85, 0.16, 12, 28, Math.PI * 1.5)), matFallbackBronze)
  jadeRing.position.set(0, 2.55, 0)
  jadeFallback.add(jadeRing)

  slotManager.registerSlot(
    {
      id: 'jade-dragon',
      label: '红山文化碧玉龙',
      category: 'relic',
      defaultPath: '/models/national/jade-dragon.glb',
      anchor: { x: 0, y: 1.42, z: 0 },
      targetHeight: 2.49,
      maxFootprint: 2.0,
      rotationY: 0,
      recommendedSource: 'Blender 精雕红山文化墨绿碧玉 C 形龙',
      promptHint: 'Hongshan culture C-shaped coiled dark green jade dragon artifact with upturned snout and sweeping flowing dorsal mane'
    },
    jadePed,
    jadeFallback
  )

  addCollider(-11.2, 11.2, -34.0, -30.0, 8, '古代中国珍宝展柜')

  // ===== 10. Floating Golden Light Dust Motes =====
  const dustCount = 140
  const dustPositions = new Float32Array(dustCount * 3)
  const dustBaseY = new Float32Array(dustCount)
  for (let i = 0; i < dustCount; i++) {
    const rx = Math.sin(i * 17.7) * 0.5 * 62
    const ry = 2.8 + ((i * 6.91) % 11.5)
    const rz = -35 + ((i * 11.3) % 62)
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
      color: 0xffe49e,
      size: 0.3,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  const dustPoints = new THREE.Points(dustGeom, dustMat)
  proceduralRoot.add(dustPoints)

  // ===== 11. Interactive Landmark Hotspots =====
  const hotspots = buildHotspotMarkers(scene, hotspotData, tracker, NATIONAL_HOTSPOT_THEME)

  // ===== 12. Lighting Presets =====
  const applyLighting = (preset: LightingPreset) => {
    const sample = envRig.applyPreset(preset)
    sunLight.position.copy(sample.sunDirection).multiplyScalar(150)
    sunLight.color.setHex(sample.sunColorHex)
    scene.fog = new THREE.FogExp2(sample.fogColorHex, sample.fogDensity)

    if (preset === 'morning') {
      sunLight.intensity = 1.65
      hemiLight.color.setHex(0xe8edf5)
      hemiLight.groundColor.setHex(0x6e5f50)
      hemiLight.intensity = 0.5
      dingSpot.intensity = 34
      westSpot.intensity = 24
      eastSpot.intensity = 24
      northSpot.intensity = 32
      beamMatGold.uniforms.uOpacity.value = 0.12
      beamMatWarm.uniforms.uOpacity.value = 0.09
      dustMat.opacity = 0.36
      matWarmGlow.emissiveIntensity = 0.9
    } else if (preset === 'sunset') {
      sunLight.intensity = 1.4
      hemiLight.color.setHex(0xc8a496)
      hemiLight.groundColor.setHex(0x47332c)
      hemiLight.intensity = 0.38
      dingSpot.intensity = 58
      westSpot.intensity = 42
      eastSpot.intensity = 42
      northSpot.intensity = 54
      beamMatGold.uniforms.uOpacity.value = 0.18
      beamMatWarm.uniforms.uOpacity.value = 0.14
      dustMat.opacity = 0.54
      matWarmGlow.emissiveIntensity = 1.5
    } else {
      sunLight.intensity = 1.85
      hemiLight.color.setHex(0xf5ecdc)
      hemiLight.groundColor.setHex(0x786858)
      hemiLight.intensity = 0.56
      dingSpot.intensity = 38
      westSpot.intensity = 28
      eastSpot.intensity = 28
      northSpot.intensity = 36
      beamMatGold.uniforms.uOpacity.value = 0.1
      beamMatWarm.uniforms.uOpacity.value = 0.08
      dustMat.opacity = 0.32
      matWarmGlow.emissiveIntensity = 0.85
    }
  }

  // ===== 13. Custom GLB Hook + Auto-Load Manifest =====
  const loadCustomGlb = createCustomGlbLoader({
    customContainer: customModelContainer,
    proceduralRoot,
    targetSpan: 95,
    offsetZ: -4,
    logLabel: 'National Museum of China'
  })

  const whenReady = slotManager.loadFromManifest('NATIONAL_MUSEUM').catch(() => undefined)

  // ===== 14. Ambient Frame Animation =====
  const update = (_delta: number, elapsed: number) => {
    animateHotspotMarkers(hotspots, elapsed, 2.2, 0.36, 0.9, 1.1)
    envRig.update(elapsed)

    const posAttr = dustGeom.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < dustCount; i++) {
      posAttr.setY(i, dustBaseY[i] + Math.sin(elapsed * 0.55 + i) * 0.42)
    }
    posAttr.needsUpdate = true
  }

  const dispose = () => {
    slotManager.dispose()
    envRig.dispose()
    tracker.disposeAll()
  }

  return {
    scene,
    meta: NATIONAL_META,
    worldBounds: NATIONAL_WORLD_BOUNDS,
    spawnPoint: NATIONAL_SPAWN_POINT,
    colliders,
    presets: NATIONAL_PRESETS,
    hotspots,
    zones: NATIONAL_ZONES,
    slotController: slotManager,
    whenReady,
    getGroundHeight: getNationalGroundHeight,
    getZoneName: getNationalZoneName,
    applyLighting,
    loadCustomGlb,
    loadCustomHdri: (url: string) => envRig.loadCustomHdri(url),
    update,
    dispose
  }
}
