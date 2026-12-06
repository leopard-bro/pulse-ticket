import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { VirtualTourHotspotVO } from '@/types/api'
import type {
  CameraPreset,
  ColliderBox,
  HotspotRuntime,
  LightingPreset,
  VirtualSceneHandle,
  ZoneLabel
} from '../types'
import {
  createBronzePatinaTexture,
  createExcavationSoilTexture,
  createMuseumSignTexture,
  createMuseumTerrazzoTexture,
  createSandstoneFacadeTexture,
  createSkyDomeTexture
} from '../textures'

/**
 * Procedural 3D Sanxingdui Museum & Ancient Shu Bronze Civilization Scene (三星堆博物馆):
 * - Exterior: "堆列三星 · 古蜀之眼" three slanted bronze-and-sandstone architectural volumes + reflective pools
 * - Central Atrium: Towering Sacred Bronze Tree (一号青铜神树) with 3 tiers x 9 curved branches, 9 solar birds & coiled dragon
 * - West Gallery: Bronze Standing Figure (青铜大立人像) + gold-masked bronze heads
 * - East Gallery: Giant Protruding-Eye Bronze Mask (青铜纵目面具) + Bronze Sun Wheels
 * - North Elevated Treasure Dais: Hammered Gold Mask (黄金面具), Royal Gold Scepter (金杖) & Sun Wheel
 * - Northern Archaeological Park: Stepped Sacrificial Pits (古蜀祭祀坑) with viewing catwalk & glass canopy
 */
export function createSanxingduiScene(hotspotData: VirtualTourHotspotVO[]): VirtualSceneHandle {
  const scene = new THREE.Scene()
  const disposables: Array<{ dispose: () => void }> = []
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj)
    return obj
  }

  // ===== Shared PBR Textures & Materials =====
  const patinaTex = track(createBronzePatinaTexture(3, 3))
  const sandstoneTex = track(createSandstoneFacadeTexture(6, 3))
  const terrazzoTex = track(createMuseumTerrazzoTexture(20, 20))
  const soilTex = track(createExcavationSoilTexture(6, 2))

  const matBronzePatina = track(
    new THREE.MeshStandardMaterial({
      map: patinaTex,
      roughness: 0.44,
      metalness: 0.68
    })
  )
  const matAntiqueBronze = track(
    new THREE.MeshStandardMaterial({
      color: 0x4c402c,
      roughness: 0.36,
      metalness: 0.78
    })
  )
  const matDarkBronzeTrim = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c251d,
      roughness: 0.42,
      metalness: 0.72
    })
  )
  const matGoldRelic = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4c84c,
      emissive: new THREE.Color(0x634306),
      emissiveIntensity: 0.28,
      roughness: 0.2,
      metalness: 0.92
    })
  )
  const matSandstone = track(
    new THREE.MeshStandardMaterial({
      map: sandstoneTex,
      roughness: 0.82,
      metalness: 0.04
    })
  )
  const matTerrazzo = track(
    new THREE.MeshStandardMaterial({
      map: terrazzoTex,
      roughness: 0.32,
      metalness: 0.16
    })
  )
  const matObsidian = track(
    new THREE.MeshStandardMaterial({
      color: 0x191f28,
      roughness: 0.28,
      metalness: 0.25
    })
  )
  const matPlazaStone = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2b9a9,
      roughness: 0.84,
      metalness: 0.02
    })
  )
  const matGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x99d6dc,
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide
    })
  )
  const matSkylightGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xaadbe0,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide
    })
  )
  const matWater = track(
    new THREE.MeshStandardMaterial({
      color: 0x225d62,
      roughness: 0.1,
      metalness: 0.42
    })
  )
  const matSoil = track(
    new THREE.MeshStandardMaterial({
      map: soilTex,
      roughness: 0.94,
      metalness: 0.0
    })
  )
  const matTimber = track(
    new THREE.MeshStandardMaterial({
      color: 0x7b5638,
      roughness: 0.78,
      metalness: 0.04
    })
  )
  const matIvory = track(
    new THREE.MeshStandardMaterial({
      color: 0xeae0c8,
      roughness: 0.55,
      metalness: 0.05
    })
  )
  const matJade = track(
    new THREE.MeshStandardMaterial({
      color: 0x5ca88d,
      roughness: 0.24,
      metalness: 0.14
    })
  )
  const matGrass = track(
    new THREE.MeshStandardMaterial({
      color: 0x4f6c4a,
      roughness: 0.94
    })
  )
  const matBamboo = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b6b3e,
      roughness: 0.85
    })
  )
  const matAccentGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6cf6f,
      emissive: new THREE.Color(0xe69f28),
      emissiveIntensity: 0.7,
      roughness: 0.25
    })
  )

  const proceduralRoot = new THREE.Group()
  proceduralRoot.name = 'SanxingduiProceduralRoot'
  scene.add(proceduralRoot)

  const customModelContainer = new THREE.Group()
  customModelContainer.name = 'CustomGlbModelContainer'
  scene.add(customModelContainer)

  const colliders: ColliderBox[] = []
  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, maxY = 20, label?: string) => {
    colliders.push({ minX, maxX, minZ, maxZ, maxY, label })
  }

  // ===== Sky Dome & Lighting =====
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: track(createSkyDomeTexture('noon')),
      side: THREE.BackSide,
      depthWrite: false
    })
  )
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(420, 32, 24)), skyMat)
  scene.add(skyDome)

  const hemiLight = new THREE.HemisphereLight(0xcbe6eb, 0x5c5346, 0.85)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff4df, 2.0)
  sunLight.position.set(75, 110, 65)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 10
  sunLight.shadow.camera.far = 320
  sunLight.shadow.camera.left = -110
  sunLight.shadow.camera.right = 110
  sunLight.shadow.camera.top = 110
  sunLight.shadow.camera.bottom = -110
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)

  // Dedicated museum interior relic accent lights (intensify dramatically at sunset/twilight!)
  const atriumSpot = new THREE.PointLight(0xffd47a, 45, 42, 1.4)
  atriumSpot.position.set(0, 14.5, 2)
  scene.add(atriumSpot)

  const westSpot = new THREE.PointLight(0x7be0cc, 28, 30, 1.5)
  westSpot.position.set(-24, 10.5, -5)
  scene.add(westSpot)

  const eastSpot = new THREE.PointLight(0x7be0cc, 28, 30, 1.5)
  eastSpot.position.set(24, 10.5, -5)
  scene.add(eastSpot)

  const treasureSpot = new THREE.PointLight(0xffcc55, 36, 30, 1.4)
  treasureSpot.position.set(0, 10.2, -31)
  scene.add(treasureSpot)

  const pitSpot = new THREE.PointLight(0xffb466, 26, 40, 1.5)
  pitSpot.position.set(0, 8.0, -64)
  scene.add(pitSpot)

  scene.fog = new THREE.FogExp2(0xd6e2e4, 0.0022)

  // Helper to place boxes concisely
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
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.25 }))
    const sign = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.2)), mat)
    sign.position.set(x, y, z)
    sign.rotation.y = rotY
    parent.add(sign)
  }

  // ===== 1. Park Ground, Entrance Plaza & Duck River Reflecting Pools =====
  const parkGround = new THREE.Mesh(track(new THREE.PlaneGeometry(820, 820)), matGrass)
  parkGround.rotation.x = -Math.PI / 2
  parkGround.position.set(0, -0.15, -10)
  parkGround.receiveShadow = true
  proceduralRoot.add(parkGround)

  // Ceremonial Stone Entrance Plaza (z = +36 to +78)
  addBox(proceduralRoot, 118, 0.22, 46, 0, -0.04, 57, matPlazaStone, false, true)
  // Central bronze-inlaid ceremonial path leading to museum entrance
  addBox(proceduralRoot, 11, 0.26, 36, 0, -0.02, 58, matObsidian, false, true)
  addBox(proceduralRoot, 0.35, 0.28, 36, -5.6, -0.01, 58, matGoldRelic, false)
  addBox(proceduralRoot, 0.35, 0.28, 36, 5.6, -0.01, 58, matGoldRelic, false)

  // Twin Mirror Reflecting Pools flanking entrance plaza
  for (const side of [-1, 1]) {
    const px = side * 34
    addBox(proceduralRoot, 36, 0.26, 20, px, -0.02, 56, matWater, false, true)
    addBox(proceduralRoot, 36.8, 0.45, 0.6, px, 0.15, 46, matSandstone, false)
    addBox(proceduralRoot, 36.8, 0.45, 0.6, px, 0.15, 66, matSandstone, false)
    addCollider(px - 18.4, px + 18.4, 46, 66, 5, '迎宾镜面水池')
  }

  // ===== 2. "堆列三星 · 古蜀之眼" Iconic Slanted New Museum Exterior =====
  // Raised Museum Main Floor Platform (y = 0 -> 1.2m, z = -42 to +38, x = -40 to +40)
  addBox(proceduralRoot, 82, 1.2, 82, 0, 0.6, -2, matTerrazzo, false, true)

  // Wide Ceremonial Entrance Steps (z = +44 -> +38, y = 0 -> 1.2m)
  for (let i = 0; i < 6; i++) {
    const sh = (i + 1) * 0.2
    addBox(proceduralRoot, 18, sh, 1.1, 0, sh / 2, 43.5 - i, matPlazaStone, true, true)
  }

  // Iconic "堆列三星" Three Slanted Geometric Architectural Mounds framing the south facade & side wings
  // Left Slanted Mound Wing (西堆体)
  const leftMound = new THREE.Group()
  leftMound.position.set(-28, 0, 34)
  proceduralRoot.add(leftMound)
  const leftWall = addBox(leftMound, 32, 13.5, 11, 0, 6.75, 0, matSandstone)
  leftWall.rotation.z = 0.08
  const leftBronzeCap = addBox(leftMound, 33.5, 1.4, 12.2, -0.5, 13.8, 0, matBronzePatina)
  leftBronzeCap.rotation.z = 0.12

  // Right Slanted Mound Wing (东堆体)
  const rightMound = new THREE.Group()
  rightMound.position.set(28, 0, 34)
  proceduralRoot.add(rightMound)
  const rightWall = addBox(rightMound, 32, 13.5, 11, 0, 6.75, 0, matSandstone)
  rightWall.rotation.z = -0.08
  const rightBronzeCap = addBox(rightMound, 33.5, 1.4, 12.2, 0.5, 13.8, 0, matBronzePatina)
  rightBronzeCap.rotation.z = -0.12

  // Center Cantilevered "古蜀之眼" (Eye of Ancient Shu) Entrance Canopy above open passage (x in [-11, 11])
  addBox(proceduralRoot, 26, 2.6, 13, 0, 12.6, 36.5, matBronzePatina)
  addBox(proceduralRoot, 27.2, 0.55, 13.6, 0, 14.1, 36.5, matGoldRelic, false)
  // Glowing golden glass "Eye" aperture on the south canopy facade
  const eyeRing = new THREE.Mesh(track(new THREE.TorusGeometry(2.6, 0.32, 12, 32)), matGoldRelic)
  eyeRing.position.set(0, 12.6, 43.2)
  eyeRing.scale.set(2.1, 0.65, 1)
  proceduralRoot.add(eyeRing)
  const eyePupil = new THREE.Mesh(track(new THREE.SphereGeometry(1.15, 16, 12)), matAccentGlow)
  eyePupil.position.set(0, 12.6, 42.9)
  eyePupil.scale.set(1.2, 0.9, 0.45)
  proceduralRoot.add(eyePupil)

  addSignboard(proceduralRoot, '三星堆博物馆', 'SANXINGDUI MUSEUM · 古蜀青铜文明', 0, 8.6, 42.8, 7.6, 2.2)

  // Museum Perimeter Exhibition Walls (West x=-40, East x=+40, North flanking passage to Excavation Park)
  addBox(proceduralRoot, 2.6, 12.5, 76, -40, 6.85, -3, matSandstone)
  addBox(proceduralRoot, 2.6, 12.5, 76, 40, 6.85, -3, matSandstone)
  addBox(proceduralRoot, 31, 12.5, 2.6, -25.5, 6.85, -42, matSandstone)
  addBox(proceduralRoot, 31, 12.5, 2.6, 25.5, 6.85, -42, matSandstone)
  // Top bronze cornice & lintel over north passage to excavation pits
  addBox(proceduralRoot, 22, 3.2, 2.8, 0, 11.4, -42, matBronzePatina)
  addBox(proceduralRoot, 82.6, 1.0, 3.4, 0, 13.4, -42, matBronzePatina, false)
  addBox(proceduralRoot, 3.4, 1.0, 77, -40, 13.4, -3, matBronzePatina, false)
  addBox(proceduralRoot, 3.4, 1.0, 77, 40, 13.4, -3, matBronzePatina, false)

  // Soaring Translucent Skylight Roof & Bronze Steel Trusses (allows panoramic view straight into atrium!)
  for (let tz = -36; tz <= 28; tz += 16) {
    addBox(proceduralRoot, 80, 0.55, 0.65, 0, 13.6, tz, matDarkBronzeTrim, false)
  }
  for (const tx of [-28, -14, 14, 28]) {
    addBox(proceduralRoot, 0.55, 0.55, 74, tx, 13.6, -3, matDarkBronzeTrim, false)
  }
  // Translucent skylight panes flanking the open central atrium lightwell
  const skylightWest = new THREE.Mesh(track(new THREE.PlaneGeometry(25, 72)), matSkylightGlass)
  skylightWest.rotation.x = Math.PI / 2
  skylightWest.position.set(-27, 13.85, -3)
  proceduralRoot.add(skylightWest)
  const skylightEast = new THREE.Mesh(track(new THREE.PlaneGeometry(25, 72)), matSkylightGlass)
  skylightEast.rotation.x = Math.PI / 2
  skylightEast.position.set(27, 13.85, -3)
  proceduralRoot.add(skylightEast)

  // Museum Wall Colliders (keeping south entrance [-10, 10] & north passage [-9, 9] open)
  addCollider(-44, -11.5, 28.5, 40.5, 20, '博物馆西前墙')
  addCollider(11.5, 44, 28.5, 40.5, 20, '博物馆东前墙')
  addCollider(-42.5, -38.2, -43, 38, 20, '博物馆西侧墙')
  addCollider(38.2, 42.5, -43, 38, 20, '博物馆东侧墙')
  addCollider(-42, -9.8, -43.5, -40.5, 20, '博物馆北西墙')
  addCollider(9.8, 42, -43.5, -40.5, 20, '博物馆北东墙')

  // ===== 3. Central Atrium Centerpiece: 一号青铜神树 (Sacred Bronze Tree, x=0, z=0) =====
  const treeGroup = new THREE.Group()
  treeGroup.name = 'SacredBronzeTree'
  treeGroup.position.set(0, 1.2, 0)
  proceduralRoot.add(treeGroup)

  // Circular obsidian & bronze plinth + glowing light ring
  const plinth1 = new THREE.Mesh(track(new THREE.CylinderGeometry(6.8, 7.4, 0.65, 32)), matObsidian)
  plinth1.position.y = 0.32
  plinth1.receiveShadow = true
  treeGroup.add(plinth1)

  const glowRing = new THREE.Mesh(track(new THREE.TorusGeometry(6.9, 0.12, 10, 48)), matAccentGlow)
  glowRing.rotation.x = Math.PI / 2
  glowRing.position.y = 0.68
  treeGroup.add(glowRing)

  // Circular glass guardrail around Sacred Tree
  const guardRing = new THREE.Mesh(
    track(new THREE.CylinderGeometry(7.2, 7.2, 1.15, 36, 1, true)),
    matGlass
  )
  guardRing.position.y = 0.72
  treeGroup.add(guardRing)
  const guardTop = new THREE.Mesh(track(new THREE.TorusGeometry(7.2, 0.08, 8, 48)), matGoldRelic)
  guardTop.rotation.x = Math.PI / 2
  guardTop.position.y = 1.3
  treeGroup.add(guardTop)

  // Three-tiered Sacred Mountain Bronze Base (底座神山)
  const mountainBase = new THREE.Mesh(track(new THREE.ConeGeometry(3.4, 2.2, 6)), matBronzePatina)
  mountainBase.position.y = 1.7
  mountainBase.castShadow = true
  treeGroup.add(mountainBase)
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const leg = new THREE.Mesh(track(new THREE.ConeGeometry(1.3, 2.1, 6)), matBronzePatina)
    leg.position.set(Math.cos(a) * 2.1, 1.55, Math.sin(a) * 2.1)
    leg.castShadow = true
    treeGroup.add(leg)
  }

  // Towering Bronze Trunk (通高雕塑化放大至 ~11.8m，气势磅礴)
  const trunkMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.72, 10.6, 14)), matBronzePatina)
  trunkMesh.position.y = 7.4
  trunkMesh.castShadow = true
  treeGroup.add(trunkMesh)

  // Three Tiers x 3 Curved Sweeping Branches (三层九枝) + Nine Solar Birds (太阳神鸟)
  const solarBirds: THREE.Group[] = []
  const tierHeights = [5.2, 8.2, 11.1]
  const tierRadii = [4.9, 4.2, 3.3]

  const birdBodyGeom = track(new THREE.ConeGeometry(0.32, 0.95, 8))
  const birdWingGeom = track(new THREE.BoxGeometry(1.15, 0.08, 0.36))
  const fruitGeom = track(new THREE.SphereGeometry(0.22, 8, 8))

  tierHeights.forEach((ty, tierIdx) => {
    const rad = tierRadii[tierIdx]
    const angleOffset = tierIdx * (Math.PI / 3)

    // Decorative collar ring on trunk at each branch tier
    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.65 - tierIdx * 0.08, 0.14, 8, 16)), matGoldRelic)
    collar.rotation.x = Math.PI / 2
    collar.position.y = ty
    treeGroup.add(collar)

    for (let b = 0; b < 3; b++) {
      const angle = angleOffset + (b * Math.PI * 2) / 3
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)

      // Graceful double-curved bronze branch (上昂后垂再翘起托鸟)
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cos * 0.45, ty, sin * 0.45),
        new THREE.Vector3(cos * (rad * 0.45), ty + 1.15, sin * (rad * 0.45)),
        new THREE.Vector3(cos * (rad * 0.85), ty - 0.15, sin * (rad * 0.85)),
        new THREE.Vector3(cos * rad, ty + 0.55, sin * rad)
      ])
      const branchGeom = track(new THREE.TubeGeometry(curve, 18, 0.16 - tierIdx * 0.02, 8, false))
      const branch = new THREE.Mesh(branchGeom, matBronzePatina)
      branch.castShadow = true
      treeGroup.add(branch)

      // Hanging bronze fruit blossom below curve apex
      const fruit = new THREE.Mesh(fruitGeom, matGoldRelic)
      fruit.position.set(cos * (rad * 0.72), ty - 0.48, sin * (rad * 0.72))
      treeGroup.add(fruit)

      // Perched Golden Solar Bird (太阳神鸟) at branch tip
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

      treeGroup.add(bird)
      solarBirds.push(bird)
    }
  })

  // Crown sun-crest finial atop trunk
  const crownSun = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.75, 0)), matGoldRelic)
  crownSun.position.y = 13.1
  treeGroup.add(crownSun)

  // Coiled Descending Bronze Dragon (盘龙) spiraling along the trunk
  const dragonPts: THREE.Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const theta = t * Math.PI * 4.2
    const r = 0.95 + (1 - t) * 0.45
    const y = 11.4 - t * 8.4
    dragonPts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r))
  }
  const dragonCurve = new THREE.CatmullRomCurve3(dragonPts)
  const dragonBody = new THREE.Mesh(track(new THREE.TubeGeometry(dragonCurve, 44, 0.22, 8, false)), matAntiqueBronze)
  dragonBody.castShadow = true
  treeGroup.add(dragonBody)
  const dragonHead = new THREE.Mesh(track(new THREE.ConeGeometry(0.45, 1.15, 6)), matGoldRelic)
  const lastPt = dragonPts[dragonPts.length - 1]
  dragonHead.position.copy(lastPt)
  dragonHead.rotation.x = Math.PI
  treeGroup.add(dragonHead)

  addCollider(-7.5, 7.5, -7.5, 7.5, 15, '一号青铜神树展台')

  // ===== 4. West Gallery: 青铜大立人像 (Bronze Standing Figure, x=-24, z=-8) =====
  const westGroup = new THREE.Group()
  westGroup.name = 'BronzeStandingFigureGallery'
  westGroup.position.set(-24, 1.2, -8)
  proceduralRoot.add(westGroup)

  // Illuminated dark-stone museum pedestal + backdrop wall
  addBox(westGroup, 7.0, 1.4, 7.0, 0, 0.7, 0, matObsidian)
  addBox(westGroup, 7.2, 0.14, 7.2, 0, 1.42, 0, matGoldRelic, false)
  addBox(westGroup, 1.2, 9.5, 13, -7.2, 4.75, 0, matObsidian)
  addSignboard(westGroup, '青铜大立人像', '东方青铜雕像之冠 · 通高 2.608 米', -6.5, 7.8, 0, 5.2, 1.5, Math.PI / 2)

  // Beast-face square pedestal (兽面方座)
  addBox(westGroup, 2.4, 1.5, 2.4, 0, 2.15, 0, matBronzePatina)
  addBox(westGroup, 1.9, 0.5, 1.9, 0, 3.1, 0, matAntiqueBronze)

  // Slender robed torso & legs (立人长袍)
  const robe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.78, 3.4, 10)), matBronzePatina)
  robe.position.y = 5.05
  robe.castShadow = true
  westGroup.add(robe)
  // Gold-inlaid front robe band
  addBox(westGroup, 0.28, 3.1, 0.15, 0, 5.05, 0.65, matGoldRelic, false)

  // Broad shoulders & iconic oversized ring-forming arms (环握双手)
  addBox(westGroup, 2.1, 0.5, 0.75, 0, 6.65, 0, matBronzePatina)
  // Left raised arm + ring hand
  const leftArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 1.6, 8)), matBronzePatina)
  leftArm.position.set(-0.92, 6.1, 0.55)
  leftArm.rotation.x = -0.8
  westGroup.add(leftArm)
  const leftHandRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.12, 8, 16)), matGoldRelic)
  leftHandRing.position.set(-0.25, 6.25, 1.25)
  westGroup.add(leftHandRing)
  // Right raised higher arm + ring hand
  const rightArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 1.6, 8)), matBronzePatina)
  rightArm.position.set(0.92, 6.45, 0.55)
  rightArm.rotation.x = -1.1
  westGroup.add(rightArm)
  const rightHandRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.12, 8, 16)), matGoldRelic)
  rightHandRing.position.set(0.25, 6.95, 1.15)
  westGroup.add(rightHandRing)

  // Angular bronze head & towering multi-tiered sun crown (高冠)
  addBox(westGroup, 0.85, 1.15, 0.9, 0, 7.45, 0, matBronzePatina)
  addBox(westGroup, 1.15, 0.85, 1.0, 0, 8.45, 0, matGoldRelic)
  const crownTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.55, 0.65, 8)), matBronzePatina)
  crownTop.position.y = 9.15
  westGroup.add(crownTop)

  // Flanking bronze human heads (戴金面罩青铜人头像) in West Gallery
  for (const hz of [-11, 11]) {
    addBox(westGroup, 2.2, 1.8, 2.2, -1.5, 0.9, hz, matObsidian)
    const headBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 1.25, 0.85)), matBronzePatina)
    headBase.position.set(-1.5, 2.45, hz)
    westGroup.add(headBase)
    // Gleaming gold mask foil on front face
    addBox(westGroup, 0.14, 0.95, 0.88, -1.04, 2.5, hz, matGoldRelic, false)
  }

  addCollider(-32.2, -19.8, -15.5, 4.5, 14, '青铜大立人像展台')

  // ===== 5. East Gallery: 青铜纵目面具 (Protruding-Eye Bronze Mask, x=+24, z=-8) =====
  const eastGroup = new THREE.Group()
  eastGroup.name = 'ProtrudingEyeMaskGallery'
  eastGroup.position.set(24, 1.2, -8)
  proceduralRoot.add(eastGroup)

  addBox(eastGroup, 7.6, 1.4, 7.6, 0, 0.7, 0, matObsidian)
  addBox(eastGroup, 7.8, 0.14, 7.8, 0, 1.42, 0, matGoldRelic, false)
  addBox(eastGroup, 1.2, 9.5, 14, 7.2, 4.75, 0, matObsidian)
  addSignboard(eastGroup, '青铜纵目面具', '宽 1.38 米 · 千里眼顺风耳神格化身', 6.5, 7.8, 0, 5.2, 1.5, -Math.PI / 2)

  // Hero Monumental Protruding-Eye Bronze Mask facing west/southwest toward center atrium
  const maskObj = new THREE.Group()
  maskObj.position.set(0, 4.6, 0)
  maskObj.rotation.y = -Math.PI / 2.2
  eastGroup.add(maskObj)

  // Sculpted bronze face plate
  addBox(maskObj, 3.8, 2.6, 0.65, 0, 0, 0, matBronzePatina)
  // Prominent brow ridges
  addBox(maskObj, 3.9, 0.35, 0.85, 0, 0.78, 0.18, matAntiqueBronze)
  // Iconic twin cylindrical protruding eyes (柱状纵目!)
  for (const side of [-1, 1]) {
    const eyeCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.36, 2.1, 14)), matBronzePatina)
    eyeCyl.rotation.x = Math.PI / 2
    eyeCyl.position.set(side * 1.05, 0.22, 1.2)
    eyeCyl.castShadow = true
    maskObj.add(eyeCyl)

    const irisRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.28, 0.06, 8, 16)), matGoldRelic)
    irisRing.position.set(side * 1.05, 0.22, 2.26)
    maskObj.add(irisRing)

    // Giant sweeping winged ears (招风大耳!)
    const ear = addBox(maskObj, 2.2, 1.9, 0.25, side * 2.75, 0.25, -0.15, matBronzePatina)
    ear.rotation.z = side * 0.28
    ear.rotation.y = -side * 0.22
  }

  // Broad hooked nose & mysterious upturned mouth line
  const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.42, 1.15, 4)), matAntiqueBronze)
  nose.position.set(0, -0.18, 0.58)
  nose.rotation.x = Math.PI / 4
  maskObj.add(nose)
  addBox(maskObj, 2.4, 0.22, 0.35, 0, -0.82, 0.32, matGoldRelic, false)

  // Towering scrolled Kuilong forehead crest (夔龙额饰)
  const crestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.9, 0.35),
    new THREE.Vector3(0, 2.2, 0.75),
    new THREE.Vector3(0, 3.1, 0.15),
    new THREE.Vector3(0, 2.75, -0.35)
  ])
  const crest = new THREE.Mesh(track(new THREE.TubeGeometry(crestCurve, 18, 0.2, 8, false)), matGoldRelic)
  crest.castShadow = true
  maskObj.add(crest)

  // Display support stanchions
  addBox(eastGroup, 0.35, 2.2, 0.35, 0, 2.4, 0, matDarkBronzeTrim)

  addCollider(19.8, 32.2, -15.5, 4.5, 14, '青铜纵目面具展台')

  // ===== 6. North Treasure Dais: 黄金面具 · 金杖 · 青铜太阳轮 (x=0, z=-32, y=2.4m) =====
  // Elevated Treasure Dais (y = 1.2 -> 2.4m, z = -26 to -40)
  addBox(proceduralRoot, 26, 1.2, 14, 0, 1.8, -33, matObsidian, false, true)
  // Steps up from main hall (z = -22 to -26, y = 1.2 -> 2.4m)
  for (let i = 0; i < 6; i++) {
    const sh = (i + 1) * 0.2
    addBox(proceduralRoot, 14, sh, 0.75, 0, 1.2 + sh / 2, -22.4 - i * 0.65, matObsidian, true, true)
  }

  addSignboard(proceduralRoot, '黄金面具与金杖珍宝台', '古蜀王权礼器与太阳崇拜', 0, 9.2, -39.5, 6.2, 1.6)

  // Center Vitrine: Hammered 24K Gold Mask (黄金面具)
  const goldMaskPed = new THREE.Group()
  goldMaskPed.position.set(0, 2.4, -32)
  proceduralRoot.add(goldMaskPed)
  addBox(goldMaskPed, 3.4, 1.5, 3.4, 0, 0.75, 0, matObsidian)
  addBox(goldMaskPed, 3.2, 3.4, 3.2, 0, 3.2, 0, matGlass, false, false)
  addBox(goldMaskPed, 3.4, 0.12, 3.4, 0, 4.95, 0, matGoldRelic, false)

  const goldMaskMesh = new THREE.Group()
  goldMaskMesh.position.set(0, 3.1, 0)
  goldMaskPed.add(goldMaskMesh)
  addBox(goldMaskMesh, 1.85, 1.55, 0.22, 0, 0, 0, matGoldRelic)
  // Sculpted angular eye sockets & tall gold nose bridge
  addBox(goldMaskMesh, 0.52, 0.22, 0.28, -0.45, 0.22, 0.06, matObsidian, false)
  addBox(goldMaskMesh, 0.52, 0.22, 0.28, 0.45, 0.22, 0.06, matObsidian, false)
  addBox(goldMaskMesh, 0.24, 0.65, 0.34, 0, -0.05, 0.14, matGoldRelic)
  addBox(goldMaskMesh, 0.85, 0.14, 0.28, 0, -0.48, 0.06, matObsidian, false)

  // West Vitrine: Royal Gold Scepter (金杖)
  const scepterPed = new THREE.Group()
  scepterPed.position.set(-7.5, 2.4, -32)
  proceduralRoot.add(scepterPed)
  addBox(scepterPed, 5.2, 1.4, 2.2, 0, 0.7, 0, matObsidian)
  addBox(scepterPed, 5.0, 2.4, 2.0, 0, 2.6, 0, matGlass, false, false)
  const scepterRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 14)), matGoldRelic)
  scepterRod.rotation.z = Math.PI / 2
  scepterRod.position.y = 2.4
  scepterPed.add(scepterRod)

  // East Vitrine: Five-Spoke Bronze Sun Wheel (青铜太阳轮)
  const wheelPed = new THREE.Group()
  wheelPed.position.set(7.5, 2.4, -32)
  proceduralRoot.add(wheelPed)
  addBox(wheelPed, 3.2, 1.4, 2.6, 0, 0.7, 0, matObsidian)
  addBox(wheelPed, 3.0, 3.2, 2.4, 0, 3.0, 0, matGlass, false, false)

  const sunWheel = new THREE.Group()
  sunWheel.position.set(0, 3.0, 0)
  wheelPed.add(sunWheel)
  const outerRim = new THREE.Mesh(track(new THREE.TorusGeometry(1.05, 0.1, 10, 32)), matBronzePatina)
  sunWheel.add(outerRim)
  const hub = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 12, 10)), matGoldRelic)
  sunWheel.add(hub)
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.05, 8)), matBronzePatina)
    spoke.rotation.z = (s * Math.PI * 2) / 5
    sunWheel.add(spoke)
  }

  addCollider(-10.5, 10.5, -34.2, -29.8, 8, '黄金珍宝展柜')

  // ===== 7. Northern Archaeological Park: 古蜀祭祀坑遗址区 (z = -46 to -82) =====
  // Elevated timber observation catwalk extending north from museum exit (z = -41 to -54, y = 1.2m)
  addBox(proceduralRoot, 14, 0.35, 13, 0, 1.05, -47.5, matTimber, true, true)
  // Viewing balcony glass railings along south edge of excavation pit
  addBox(proceduralRoot, 14, 1.05, 0.14, 0, 1.72, -53.9, matGlass, false)
  addBox(proceduralRoot, 14.2, 0.12, 0.18, 0, 2.26, -53.9, matGoldRelic, false)

  // Protective Arched Steel-and-Glass Excavation Canopy over the Sacrificial Pits
  for (let cz = -52; cz >= -78; cz -= 8.5) {
    const arch = new THREE.Mesh(
      track(new THREE.TorusGeometry(22, 0.32, 8, 28, Math.PI)),
      matDarkBronzeTrim
    )
    arch.position.set(0, 0.5, cz)
    proceduralRoot.add(arch)
  }
  const canopyGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(22.2, 22.2, 28, 24, 1, true, 0, Math.PI)),
    matSkylightGlass
  )
  canopyGlass.rotation.z = Math.PI / 2
  canopyGlass.rotation.y = Math.PI / 2
  canopyGlass.position.set(0, 0.5, -65)
  proceduralRoot.add(canopyGlass)

  // Stepped Earthen Archaeological Excavation Pits (祭祀坑探方)
  // Outer excavated rim & inner stepped trench floor
  addBox(proceduralRoot, 36, 1.2, 24, 0, -0.55, -66, matSoil, false, true)
  // Two iconic sunken pit frames (一号坑 / 二号坑) with bronze & ivory excavation relics
  for (const pitX of [-8.5, 8.5]) {
    addBox(proceduralRoot, 13, 0.25, 16, pitX, -0.05, -66, matSoil, false, true)
    // Trench border wooden shoring beams
    addBox(proceduralRoot, 13.4, 0.5, 0.4, pitX, 0.2, -58, matTimber)
    addBox(proceduralRoot, 13.4, 0.5, 0.4, pitX, 0.2, -74, matTimber)
    addBox(proceduralRoot, 0.4, 0.5, 16.4, pitX - 6.5, 0.2, -66, matTimber)
    addBox(proceduralRoot, 0.4, 0.5, 16.4, pitX + 6.5, 0.2, -66, matTimber)

    // Buried ancient elephant ivory tusks (象牙) & bronze vessels & jade cong (玉琮)
    for (let k = 0; k < 4; k++) {
      const tuskCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(pitX - 3.2 + k * 1.9, 0.22, -69 + k * 1.4),
        new THREE.Vector3(pitX - 1.5 + k * 1.4, 0.42, -65 + k * 1.1),
        new THREE.Vector3(pitX + 0.8 + k * 0.8, 0.18, -62 + k * 0.9)
      ])
      const tusk = new THREE.Mesh(track(new THREE.TubeGeometry(tuskCurve, 12, 0.14, 7, false)), matIvory)
      proceduralRoot.add(tusk)
    }
    const bronzeZun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.42, 1.1, 10)), matBronzePatina)
    bronzeZun.position.set(pitX - 2.2, 0.55, -63.5)
    bronzeZun.rotation.z = 0.45
    proceduralRoot.add(bronzeZun)
    addBox(proceduralRoot, 0.95, 0.95, 0.95, pitX + 2.6, 0.48, -67.5, matJade)
  }

  // Prevent stepping off the viewing catwalk into the excavation pits
  addCollider(-22, 22, -78, -53.8, 5, '祭祀坑考古保护区')

  // ===== 8. Sichuan Landscape: Bamboo Groves & Perimeter Park Accent =====
  const bambooClusters: [number, number][] = [
    [-54, 48], [-56, 20], [-54, -12], [-52, -46], [-44, -74],
    [54, 48], [56, 20], [54, -12], [52, -46], [44, -74]
  ]
  const stalkGeom = track(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 6))
  const leafGeom = track(new THREE.ConeGeometry(2.1, 4.2, 7))
  for (const [bx, bz] of bambooClusters) {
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

  // ===== 9. Interactive 3D Landmark Hotspots =====
  const hotspots: HotspotRuntime[] = []
  const markerOuterGeom = track(new THREE.OctahedronGeometry(0.82, 0))
  const markerRingGeom = track(new THREE.TorusGeometry(1.3, 0.08, 8, 24))
  const markerBeamGeom = track(new THREE.CylinderGeometry(0.06, 0.14, 2.8, 8))
  const markerHitGeom = track(new THREE.SphereGeometry(2.1, 10, 8))

  const markerCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x62e8c8,
      emissive: new THREE.Color(0x1f9c85),
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.55
    })
  )
  const markerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf7d57a,
      transparent: true,
      opacity: 0.82
    })
  )
  const markerBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x52d6b6,
      transparent: true,
      opacity: 0.25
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

  // ===== 10. Continuous Terrain Elevation Function =====
  const getGroundHeight = (x: number, z: number): number => {
    // North elevated Treasure Dais (y = 2.4m) & steps from main hall (y = 1.2 -> 2.4m)
    if (Math.abs(x) <= 13 && z <= -26 && z >= -40) {
      return 2.4
    }
    if (Math.abs(x) <= 7.2 && z < -22 && z > -26) {
      const t = (-22 - z) / 4.0
      return 1.2 + Math.min(1.2, Math.max(0, t * 1.2))
    }
    // Museum main interior floor & northern observation catwalk (y = 1.2m)
    if (Math.abs(x) <= 40 && z <= 38 && z >= -42) {
      return 1.2
    }
    if (Math.abs(x) <= 7.2 && z < -42 && z >= -54) {
      return 1.2
    }
    // Ceremonial entrance steps (z = +44 -> +38, y = 0 -> 1.2m)
    if (Math.abs(x) <= 9.2 && z > 38 && z <= 44) {
      const t = (44 - z) / 6.0
      return Math.min(1.2, Math.max(0, t * 1.2))
    }
    return 0
  }

  // ===== 11. Spatial Zones for Live HUD Location Badge =====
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
      if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
        return zDef.name
      }
    }
    return '三星堆博物馆园区'
  }

  // ===== 12. Panoramic Camera Presets (framed cleanly below trusses/arches for unobstructed views) =====
  const presets: CameraPreset[] = [
    {
      id: 'museum-aerial',
      label: '馆区鸟瞰',
      position: { x: 68, y: 58, z: 76 },
      target: { x: 0, y: 5, z: -8 }
    },
    {
      id: 'sacred-tree-atrium',
      label: '神树中庭',
      position: { x: 13, y: 10.2, z: 18 },
      target: { x: 0, y: 7.4, z: 0 }
    },
    {
      id: 'bronze-relics',
      label: '纵目与立人',
      position: { x: 0, y: 10.8, z: 22 },
      target: { x: 0, y: 5.5, z: -14 }
    },
    {
      id: 'excavation-pits',
      label: '祭祀坑遗址',
      position: { x: 0, y: 9.2, z: -47 },
      target: { x: 0, y: 0.4, z: -66 }
    }
  ]

  // ===== 13. Three Lighting Presets (清晨 / 正午 / 黄昏暮色展厅) =====
  const applyLighting = (preset: LightingPreset) => {
    skyMat.map = track(createSkyDomeTexture(preset))
    skyMat.needsUpdate = true

    if (preset === 'morning') {
      sunLight.position.set(95, 44, 60)
      sunLight.color.setHex(0xffe5bd)
      sunLight.intensity = 1.85
      hemiLight.color.setHex(0xcbe2ee)
      hemiLight.groundColor.setHex(0x635b4f)
      hemiLight.intensity = 0.8
      atriumSpot.intensity = 42
      westSpot.intensity = 28
      eastSpot.intensity = 28
      treasureSpot.intensity = 38
      pitSpot.intensity = 24
      scene.fog = new THREE.FogExp2(0xdce5e2, 0.0028)
      matAccentGlow.emissiveIntensity = 0.85
    } else if (preset === 'sunset') {
      // Dramatic Ancient Shu twilight exterior + vibrant glowing museum spotlights inside!
      sunLight.position.set(-100, 26, 40)
      sunLight.color.setHex(0xff9a5c)
      sunLight.intensity = 1.65
      hemiLight.color.setHex(0x9fb2d4)
      hemiLight.groundColor.setHex(0x3c342e)
      hemiLight.intensity = 0.65
      atriumSpot.intensity = 86
      westSpot.intensity = 58
      eastSpot.intensity = 58
      treasureSpot.intensity = 78
      pitSpot.intensity = 58
      scene.fog = new THREE.FogExp2(0x69525a, 0.0026)
      matAccentGlow.emissiveIntensity = 1.65
    } else {
      // noon
      sunLight.position.set(75, 112, 65)
      sunLight.color.setHex(0xfff6e8)
      sunLight.intensity = 2.05
      hemiLight.color.setHex(0xd2eaee)
      hemiLight.groundColor.setHex(0x6c655a)
      hemiLight.intensity = 0.88
      atriumSpot.intensity = 45
      westSpot.intensity = 30
      eastSpot.intensity = 30
      treasureSpot.intensity = 40
      pitSpot.intensity = 28
      scene.fog = new THREE.FogExp2(0xd7e3e5, 0.002)
      matAccentGlow.emissiveIntensity = 0.7
    }
  }

  // ===== 14. Optional External GLB/GLTF Model Slot =====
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

  // ===== 15. Per-frame Ambient Animations =====
  const update = (_delta: number, elapsed: number) => {
    for (let i = 0; i < hotspots.length; i++) {
      const h = hotspots[i]
      h.group.position.y = h.baseY + Math.sin(elapsed * 2.2 + i * 1.1) * 0.36
      h.group.children[0].rotation.y = elapsed * 1.15 + i
    }
    // Gentle ceremonial rotation on the Bronze Sun Wheel & hovering glow on Sacred Tree solar birds
    sunWheel.rotation.z = elapsed * 0.25
    crownSun.rotation.y = elapsed * 0.9
    for (let i = 0; i < solarBirds.length; i++) {
      solarBirds[i].position.y += Math.sin(elapsed * 2.5 + i) * 0.0012
    }
    matWater.roughness = 0.09 + Math.sin(elapsed * 1.5) * 0.03
  }

  const dispose = () => {
    for (const d of disposables) {
      d.dispose()
    }
  }

  return {
    scene,
    worldBounds: { minX: -62, maxX: 62, minZ: -80, maxZ: 74 },
    // Spawn inside the grand atrium entrance looking straight at the towering Sacred Bronze Tree!
    spawnPoint: { x: 0, z: 24, yaw: 0, pitch: 0.1 },
    colliders,
    presets,
    hotspots,
    zones,
    getGroundHeight,
    getZoneName,
    applyLighting,
    loadCustomGlb,
    update,
    dispose
  }
}
