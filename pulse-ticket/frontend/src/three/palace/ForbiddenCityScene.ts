import * as THREE from 'three'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'
import type { ColliderBox, LightingPreset, SceneBuildContext, VirtualSceneHandle } from '../types'
import { EnvironmentRig } from '../environment'
import { ModelSlotManager } from '../modelSlots'
import { createBakedLightmapSession } from '../shared/bakedController'
import { createCustomGlbLoader } from '../shared/customGlb'
import { DisposableTracker } from '../shared/disposables'
import { animateHotspotMarkers, buildHotspotMarkers } from '../shared/hotspots'
import { createPlaqueTexture } from '../textures/palace'
import {
  getPalaceGroundHeight,
  getPalaceZoneName,
  PALACE_BRIDGE_WIDTHS,
  PALACE_BRIDGE_XS,
  PALACE_HOTSPOT_THEME,
  PALACE_META,
  PALACE_PRESETS,
  PALACE_SPAWN_POINT,
  PALACE_TERRACE_COLLIDERS,
  PALACE_WORLD_BOUNDS,
  PALACE_ZONES
} from './config'
import { createPalaceBakedMaterialMap, createPalaceMaterials } from './materials'
import { createHipRoofGeometry, createPyramidRoofGeometry } from './roofGeometry'

export function createForbiddenCityScene(
  hotspotData: VirtualTourHotspotVO[],
  context?: SceneBuildContext
): VirtualSceneHandle {
  const scene = new THREE.Scene()
  const tracker = new DisposableTracker()
  const track = <T extends { dispose: () => void }>(obj: T): T => tracker.track(obj)

  // ===== 1. Physical Sky + GPU PMREM Image-Based Lighting (IBL) =====
  const envRig = new EnvironmentRig(scene, context?.renderer ?? null, 'outdoor-sky')
  const slotManager = new ModelSlotManager()

  // ===== 2. Procedural PBR Material Library =====
  const {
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
  } = createPalaceMaterials(tracker)

  const proceduralRoot = new THREE.Group()
  proceduralRoot.name = 'ForbiddenCityProceduralRoot'
  scene.add(proceduralRoot)

  // Architectural base geometry replaced by Blender Cycles GI baked imperial axis when enabled
  const proceduralAxisShell = new THREE.Group()
  proceduralAxisShell.name = 'ForbiddenCityProceduralAxisShell'
  proceduralRoot.add(proceduralAxisShell)

  const customModelContainer = new THREE.Group()
  customModelContainer.name = 'CustomGlbModelContainer'
  scene.add(customModelContainer)

  const colliders: ColliderBox[] = []
  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, maxY = 20, label?: string) => {
    colliders.push({ minX, maxX, minZ, maxZ, maxY, label })
  }

  // ===== 3. Lighting Rig (Driven Physically by EnvironmentRig Sun Vector) =====
  const hemiLight = new THREE.HemisphereLight(0xd4e8ff, 0x8f7d65, 0.62)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.65)
  sunLight.position.set(85, 115, 70)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 15
  sunLight.shadow.camera.far = 380
  sunLight.shadow.camera.left = -125
  sunLight.shadow.camera.right = 125
  sunLight.shadow.camera.top = 135
  sunLight.shadow.camera.bottom = -135
  sunLight.shadow.bias = -0.0003
  sunLight.shadow.normalBias = 0.045
  scene.add(sunLight)

  const fillLight = new THREE.DirectionalLight(0xb8d4ff, 0.35)
  fillLight.position.set(-70, 50, -60)
  scene.add(fillLight)

  // Subtle warm evening lantern lights along the central imperial avenue
  const duskLanternLights: THREE.PointLight[] = []
  const lanternHaloSprites: THREE.Sprite[] = []

  scene.fog = new THREE.FogExp2(0xdce6ee, 0.0017)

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

  const addPlaque = (parent: THREE.Object3D, title: string, x: number, y: number, z: number, width = 3.8, height = 1.8) => {
    const tex = track(createPlaqueTexture(title))
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.3,
        metalness: 0.3,
        envMapIntensity: 1.15
      })
    )
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(width, height, 0.24)), mat)
    mesh.position.set(x, y, z)
    parent.add(mesh)
  }

  /**
   * Adds white marble balustrade segments along a horizontal line.
   */
  const addBalustradeRow = (
    parent: THREE.Object3D,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    step = 3.6
  ) => {
    const dx = x2 - x1
    const dz = z2 - z1
    const length = Math.hypot(dx, dz)
    if (length < 0.5) return
    const angle = Math.atan2(dx, dz)

    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.92, length)), matMarbleBright)
    rail.position.set((x1 + x2) / 2, baseY + 0.46, (z1 + z2) / 2)
    rail.rotation.y = angle
    rail.castShadow = true
    rail.receiveShadow = true
    parent.add(rail)

    const count = Math.max(2, Math.floor(length / step) + 1)
    const postGeom = track(new THREE.BoxGeometry(0.42, 1.32, 0.42))
    const capGeom = track(new THREE.SphereGeometry(0.22, 10, 8))
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const px = x1 + dx * t
      const pz = z1 + dz * t
      const post = new THREE.Mesh(postGeom, matMarbleBright)
      post.position.set(px, baseY + 0.66, pz)
      post.castShadow = true
      parent.add(post)

      const cap = new THREE.Mesh(capGeom, matMarbleBright)
      cap.position.set(px, baseY + 1.38, pz)
      parent.add(cap)
    }
  }

  /**
   * Adds golden diagonal hip ridges (垂脊) & stylized roof corner beasts (脊兽) to major halls.
   */
  const addCornerHipRidges = (
    parent: THREE.Object3D,
    baseW: number,
    baseD: number,
    ridgeLen: number,
    roofBaseY: number,
    roofH: number
  ) => {
    const hw = baseW / 2 + 0.3
    const hd = baseD / 2 + 0.3
    const hr = Math.min(ridgeLen / 2, hw - 0.5)
    const corners: Array<[number, number, number]> = [
      [-hw, hd, -hr],
      [hw, hd, hr],
      [-hw, -hd, -hr],
      [hw, -hd, hr]
    ]
    const beastGeom = track(new THREE.ConeGeometry(0.22, 0.58, 6))
    for (const [cx, cz, rx] of corners) {
      const pStart = new THREE.Vector3(cx, roofBaseY + 0.45, cz)
      const pMid = new THREE.Vector3(
        THREE.MathUtils.lerp(cx, rx, 0.52),
        roofBaseY + roofH * 0.42,
        cz * 0.48
      )
      const pEnd = new THREE.Vector3(rx, roofBaseY + roofH + 0.08, 0)
      const curve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd])
      const ridgeMesh = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 12, 0.2, 6, false)), matGold)
      parent.add(ridgeMesh)

      // Stylized immortal rider & ridge beasts perched near the upturned corner tip
      for (const u of [0.05, 0.14, 0.22]) {
        const pt = curve.getPoint(u)
        const beast = new THREE.Mesh(beastGeom, matGold)
        beast.position.set(pt.x, pt.y + 0.32, pt.z)
        parent.add(beast)
      }
    }
  }

  /**
   * Builds a classic imperial wooden hall with columns, lattice doors, Hexi painted frieze,
   * curved upturned double/single-eave golden roofs, hip ridges, ridge beam & chiwen dragons.
   */
  const buildPalaceHall = (opts: {
    name: string
    plaque?: string
    x: number
    y: number
    z: number
    width: number
    depth: number
    wallHeight: number
    doubleEave?: boolean
    pyramidal?: boolean
    roofHeight?: number
    colCountX?: number
    colCountZ?: number
    openCenterPassage?: boolean
    ornateRidges?: boolean
  }) => {
    const group = new THREE.Group()
    group.name = opts.name
    group.position.set(opts.x, opts.y, opts.z)
    proceduralRoot.add(group)

    const { width, depth, wallHeight } = opts
    const roofH = opts.roofHeight ?? (opts.doubleEave ? 6.6 : 4.6)

    // Ground contact AO shadow directly under hall footprint
    addContactShadow(group, width + 5.5, depth + 5.5, 0, 0, 0, 0.48)

    // Main hall core body
    if (opts.openCenterPassage) {
      const sideW = (width - 8.4) / 2
      addBox(group, sideW, wallHeight, depth - 2.6, -(4.2 + sideW / 2), wallHeight / 2, 0, matCrimsonWall)
      addBox(group, sideW, wallHeight, depth - 2.6, 4.2 + sideW / 2, wallHeight / 2, 0, matCrimsonWall)
      addBox(group, 8.8, 2.2, depth - 2.6, 0, wallHeight - 1.1, 0, matCrimsonWall)
    } else {
      addBox(group, width - 2.6, wallHeight, depth - 2.8, 0, wallHeight / 2, 0, matCrimsonWall)
      addBox(group, width - 6.0, wallHeight - 1.2, 0.3, 0, (wallHeight - 1.2) / 2, (depth - 2.7) / 2 + 0.08, matDoors)
      addBox(group, width - 6.0, wallHeight - 1.2, 0.3, 0, (wallHeight - 1.2) / 2, -(depth - 2.7) / 2 - 0.08, matDoors)
    }

    // Perimeter glossy vermilion lacquered columns (朱漆大柱)
    const cx = opts.colCountX ?? Math.max(4, Math.round(width / 4.2))
    const cz = opts.colCountZ ?? Math.max(3, Math.round(depth / 4.8))
    const pillarGeom = track(new THREE.CylinderGeometry(0.36, 0.41, wallHeight, 14))
    const plinthGeom = track(new THREE.CylinderGeometry(0.54, 0.64, 0.44, 14))

    const addPillar = (px: number, pz: number) => {
      const col = new THREE.Mesh(pillarGeom, matPillar)
      col.position.set(px, wallHeight / 2, pz)
      col.castShadow = true
      group.add(col)

      const plinth = new THREE.Mesh(plinthGeom, matMarbleBright)
      plinth.position.set(px, 0.22, pz)
      group.add(plinth)
    }

    for (let i = 0; i < cx; i++) {
      const px = -width / 2 + 0.7 + (i * (width - 1.4)) / (cx - 1)
      if (!opts.openCenterPassage || Math.abs(px) > 3.6) {
        addPillar(px, depth / 2 - 0.6)
        addPillar(px, -depth / 2 + 0.6)
      }
    }
    for (let j = 1; j < cz - 1; j++) {
      const pz = -depth / 2 + 0.6 + (j * (depth - 1.2)) / (cz - 1)
      addPillar(-width / 2 + 0.7, pz)
      addPillar(width / 2 - 0.7, pz)
    }

    // Hexi painted architrave & 3D relief dougong band (和玺彩绘额枋斗拱)
    addBox(group, width + 0.7, 1.45, depth + 0.7, 0, wallHeight + 0.45, 0, matHexi)
    // Recessed dark shadow soffit directly beneath lower eaves for realistic architectural depth
    addBox(group, width + 3.2, 0.24, depth + 3.0, 0, wallHeight + 0.96, 0, matEaveShadow, false, false)

    // Roof assembly
    if (opts.pyramidal) {
      const pyr = new THREE.Mesh(
        track(createPyramidRoofGeometry(width + 5.2, depth + 5.2, roofH)),
        matRoof
      )
      pyr.position.y = wallHeight + 1.0
      pyr.castShadow = true
      pyr.receiveShadow = true
      group.add(pyr)

      if (opts.ornateRidges) {
        addCornerHipRidges(group, width + 5.2, depth + 5.2, 0.3, wallHeight + 1.0, roofH)
      }

      // Gilded lotus finial (鎏金宝顶)
      const spireBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 1.35, 0.8, 16)), matGold)
      spireBase.position.y = wallHeight + 1.0 + roofH + 0.2
      group.add(spireBase)
      const spireOrb = new THREE.Mesh(track(new THREE.SphereGeometry(0.85, 18, 14)), matGold)
      spireOrb.position.y = wallHeight + 1.0 + roofH + 1.3
      group.add(spireOrb)
      const spireTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.42, 1.5, 14)), matGold)
      spireTip.position.y = wallHeight + 1.0 + roofH + 2.5
      group.add(spireTip)
    } else if (opts.doubleEave) {
      const lowerW = width + 6.0
      const lowerD = depth + 5.8
      const lowerH = 2.65
      const lowerRoof = new THREE.Mesh(
        track(createHipRoofGeometry(lowerW, lowerD, width * 0.78, lowerH, 0.55)),
        matRoof
      )
      lowerRoof.position.y = wallHeight + 0.92
      lowerRoof.castShadow = true
      lowerRoof.receiveShadow = true
      group.add(lowerRoof)

      // Clerestory painted frieze between lower & upper eaves
      const upperBaseY = wallHeight + 2.65
      addBox(group, width * 0.84, 2.25, depth * 0.76, 0, upperBaseY + 0.9, 0, matHexi)
      addBox(group, width * 0.9 + 1.8, 0.24, depth * 0.82 + 1.6, 0, upperBaseY + 1.82, 0, matEaveShadow, false, false)

      const upperW = width * 0.92 + 3.4
      const upperD = depth * 0.84 + 3.2
      const ridgeLen = width * 0.56
      const upperRoof = new THREE.Mesh(
        track(createHipRoofGeometry(upperW, upperD, ridgeLen, roofH, 0.65)),
        matRoof
      )
      upperRoof.position.y = upperBaseY + 1.85
      upperRoof.castShadow = true
      upperRoof.receiveShadow = true
      group.add(upperRoof)

      if (opts.ornateRidges) {
        addCornerHipRidges(group, upperW, upperD, ridgeLen, upperBaseY + 1.85, roofH)
        addCornerHipRidges(group, lowerW, lowerD, width * 0.78, wallHeight + 0.92, lowerH)
      }

      // Ridge beam (正脊) + Chiwen dragons (鸱吻)
      const ridgeY = upperBaseY + 1.85 + roofH
      addBox(group, ridgeLen + 0.9, 0.76, 0.62, 0, ridgeY + 0.22, 0, matGold, false)
      addBox(group, 1.0, 1.95, 0.76, -ridgeLen / 2 - 0.1, ridgeY + 0.9, 0, matGold, false)
      addBox(group, 1.0, 1.95, 0.76, ridgeLen / 2 + 0.1, ridgeY + 0.9, 0, matGold, false)
    } else {
      const ridgeLen = width * 0.62
      const roof = new THREE.Mesh(
        track(createHipRoofGeometry(width + 4.4, depth + 4.2, ridgeLen, roofH, 0.42)),
        matRoof
      )
      roof.position.y = wallHeight + 0.92
      roof.castShadow = true
      roof.receiveShadow = true
      group.add(roof)

      const ridgeY = wallHeight + 0.92 + roofH
      addBox(group, ridgeLen + 0.6, 0.55, 0.45, 0, ridgeY + 0.15, 0, matGold, false)
      addBox(group, 0.7, 1.3, 0.55, -ridgeLen / 2, ridgeY + 0.55, 0, matGold, false)
      addBox(group, 0.7, 1.3, 0.55, ridgeLen / 2, ridgeY + 0.55, 0, matGold, false)
    }

    if (opts.plaque) {
      addPlaque(group, opts.plaque, 0, wallHeight + 0.35, depth / 2 + 0.52, Math.min(4.6, width * 0.18), 1.9)
    }

    return group
  }

  /**
   * Adds a stepped white marble staircase facing south (+Z) or north (-Z).
   */
  const addStaircase = (
    x: number,
    zBottom: number,
    zTop: number,
    yBottom: number,
    yTop: number,
    width: number,
    hasImperialSlab = false
  ) => {
    const steps = Math.max(5, Math.round((yTop - yBottom) * 3.5))
    const dz = (zTop - zBottom) / steps
    const dy = (yTop - yBottom) / steps

    for (let i = 0; i < steps; i++) {
      const sh = dy * (i + 1)
      const sz = zBottom + dz * (i + 0.5)
      addBox(proceduralAxisShell, width, sh, Math.abs(dz) + 0.08, x, yBottom + sh / 2, sz, matMarble, true, true)
    }

    const length = Math.hypot(zTop - zBottom, yTop - yBottom)
    const slopeAngle = Math.atan2(yTop - yBottom, Math.abs(zTop - zBottom))
    const dirSign = zTop < zBottom ? 1 : -1
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.95, length)), matMarbleBright)
      rail.position.set(x + side * (width / 2 + 0.22), (yBottom + yTop) / 2 + 0.35, (zBottom + zTop) / 2)
      rail.rotation.x = dirSign * slopeAngle
      rail.castShadow = true
      proceduralAxisShell.add(rail)
    }

    if (hasImperialSlab) {
      const slab = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.32, length + 0.2)), matImperialPath)
      slab.position.set(x, (yBottom + yTop) / 2 + 0.18, (zBottom + zTop) / 2)
      slab.rotation.x = dirSign * slopeAngle
      slab.receiveShadow = true
      proceduralAxisShell.add(slab)
    }
  }

  // ===== 4. Base Ground, Distant Jingshan Park Horizon & Imperial Avenue =====
  const outerBackdrop = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1100, 1100)),
    track(new THREE.MeshStandardMaterial({ color: 0x5f6b59, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.25 }))
  )
  outerBackdrop.rotation.x = -Math.PI / 2
  outerBackdrop.position.set(0, -0.18, -10)
  outerBackdrop.receiveShadow = true
  proceduralRoot.add(outerBackdrop)

  // Distant Jingshan Hill (景山) + Wanchun Pavilion silhouette north of the Forbidden City for depth
  const matHill = track(new THREE.MeshStandardMaterial({ color: 0x3b4f3d, roughness: 0.95, envMapIntensity: 0.25 }))
  const hillConfigs: Array<[number, number, number, number, number]> = [
    [0, -240, 82, 34, 48],
    [-95, -255, 68, 22, 42],
    [95, -255, 68, 22, 42],
    [-190, -230, 88, 18, 52],
    [190, -230, 88, 18, 52]
  ]
  for (const [hx, hz, rx, ry, rz] of hillConfigs) {
    const hill = new THREE.Mesh(track(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)), matHill)
    hill.scale.set(rx, ry, rz)
    hill.position.set(hx, -1, hz)
    proceduralRoot.add(hill)
  }
  // Wanchun Pavilion (万春亭) golden silhouette atop Jingshan peak along central axis
  const wanchun = new THREE.Mesh(track(createPyramidRoofGeometry(13, 13, 8)), matRoof)
  wanchun.position.set(0, 34, -240)
  proceduralRoot.add(wanchun)
  addBox(proceduralRoot, 9, 5, 9, 0, 31.5, -240, matCrimsonWall, false, false)

  const groundMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(176, 232)), matGround)
  groundMesh.rotation.x = -Math.PI / 2
  groundMesh.position.set(0, 0, -13)
  groundMesh.receiveShadow = true
  proceduralAxisShell.add(groundMesh)

  // Raised central white-marble imperial road (御道)
  addBox(proceduralAxisShell, 7.6, 0.08, 178, 0, 0.04, 15, matImperialPath, false, true)

  // ===== 5. 午门 (Meridian Gate / Wufenglou, z = +72) =====
  const meridianGroup = new THREE.Group()
  proceduralRoot.add(meridianGroup)

  const bastH = 8.8
  const bastD = 14
  addContactShadow(proceduralAxisShell, 78, 20, 0, 0, 72, 0.5)
  addBox(proceduralAxisShell, 6.1, bastH, bastD, -6.45, bastH / 2, 72, matCrimsonWall)
  addBox(proceduralAxisShell, 6.1, bastH, bastD, 6.45, bastH / 2, 72, matCrimsonWall)
  addBox(proceduralAxisShell, 22.5, bastH, bastD, -24.75, bastH / 2, 72, matCrimsonWall)
  addBox(proceduralAxisShell, 22.5, bastH, bastD, 24.75, bastH / 2, 72, matCrimsonWall)
  addBox(proceduralAxisShell, 72, 2.8, bastD, 0, bastH - 1.4, 72, matCrimsonWall)
  addBox(proceduralAxisShell, 72.4, 0.55, bastD + 0.4, 0, bastH + 0.25, 72, matMarbleBright)
  addPlaque(meridianGroup, '午门', 0, 7.3, 79.15, 3.8, 1.8)

  addBox(proceduralAxisShell, 11, bastH, 26, -34.5, bastH / 2, 85, matCrimsonWall)
  addBox(proceduralAxisShell, 11, bastH, 26, 34.5, bastH / 2, 85, matCrimsonWall)

  const meridianUpperFallback = new THREE.Group()
  meridianUpperFallback.name = 'MeridianWufenglouFallback'
  meridianGroup.add(meridianUpperFallback)

  const meridianMainHall = buildPalaceHall({
    name: 'MeridianMainHall',
    x: 0,
    y: bastH + 0.4,
    z: 72,
    width: 34,
    depth: 11.5,
    wallHeight: 5.4,
    doubleEave: true,
    roofHeight: 4.4,
    colCountX: 9,
    colCountZ: 3,
    ornateRidges: true
  })
  meridianUpperFallback.add(meridianMainHall)

  const wingPavCoords: [number, number][] = [
    [-34.5, 72],
    [34.5, 72],
    [-34.5, 95],
    [34.5, 95]
  ]
  for (const [px, pz] of wingPavCoords) {
    const pav = buildPalaceHall({
      name: `WufengPavilion_${px}_${pz}`,
      x: px,
      y: bastH + 0.4,
      z: pz,
      width: 9.2,
      depth: 9.2,
      wallHeight: 4.6,
      pyramidal: true,
      roofHeight: 4.5,
      colCountX: 4,
      colCountZ: 4
    })
    meridianUpperFallback.add(pav)
  }
  for (const side of [-1, 1]) {
    addBox(meridianUpperFallback, 6.2, 3.6, 15, side * 34.5, bastH + 2.2, 83.5, matCrimsonWall)
    const wingRoof = new THREE.Mesh(track(createHipRoofGeometry(16, 8.2, 13, 2.2, 0.28)), matRoof)
    wingRoof.rotation.y = Math.PI / 2
    wingRoof.position.set(side * 34.5, bastH + 4.1, 83.5)
    meridianUpperFallback.add(wingRoof)
  }

  slotManager.registerSlot(
    {
      id: 'meridian-wufenglou',
      label: '午门 · 五凤楼',
      category: 'landmark',
      defaultPath: '/models/palace/meridian-wufenglou.glb',
      anchor: { x: 0, y: 9.22, z: 82.75 },
      targetHeight: 17.08,
      maxFootprint: 83.5,
      rotationY: 0,
      recommendedSource: 'Blender 精雕紫禁城五凤楼建筑群',
      promptHint: 'Meridian Gate Wufenglou Five-Phoenix Towers of Forbidden City, double-eave yellow glazed hip roof central hall with four square pyramidal wing pavilions'
    },
    proceduralRoot,
    meridianUpperFallback
  )

  addCollider(-9.5, -3.5, 65, 79, 25, '午门中墩西')
  addCollider(3.5, 9.5, 65, 79, 25, '午门中墩东')
  addCollider(-40, -13.5, 65, 79, 25, '午门西城台')
  addCollider(13.5, 40, 65, 79, 25, '午门东城台')
  addCollider(-40.5, -28.5, 72, 99, 25, '午门西雁翅')
  addCollider(28.5, 40.5, 72, 99, 25, '午门东雁翅')

  // ===== 6. 内金水河与五座金水桥 (z = +44) =====
  const riverMesh = new THREE.Mesh(track(new THREE.BoxGeometry(156, 0.35, 9.2)), matWater)
  riverMesh.position.set(0, -0.05, 44)
  riverMesh.receiveShadow = true
  proceduralRoot.add(riverMesh)

  const bridgeXs = PALACE_BRIDGE_XS
  const bridgeWidths = PALACE_BRIDGE_WIDTHS

  addBox(proceduralAxisShell, 156, 0.4, 0.8, 0, 0.2, 48.8, matMarbleBright)
  addBox(proceduralAxisShell, 156, 0.4, 0.8, 0, 0.2, 39.2, matMarbleBright)

  const riverGaps: Array<[number, number]> = [
    [-76, -27.3],
    [-22.7, -15.5],
    [-10.5, -3.8],
    [3.8, 10.5],
    [15.5, 22.7],
    [27.3, 76]
  ]
  for (const [gx1, gx2] of riverGaps) {
    addBalustradeRow(proceduralAxisShell, gx1, 48.8, gx2, 48.8, 0.2, 3.8)
    addBalustradeRow(proceduralAxisShell, gx1, 39.2, gx2, 39.2, 0.2, 3.8)
    addCollider(gx1, gx2, 39.0, 49.0, 5, '内金水河')
  }

  bridgeXs.forEach((bx, idx) => {
    const bw = bridgeWidths[idx]
    const segs = 12
    const span = 10.8
    for (let s = 0; s < segs; s++) {
      const t = (s + 0.5) / segs
      const bz = 49.4 - t * span
      const archH = Math.sin(t * Math.PI) * 1.35
      addBox(proceduralAxisShell, bw, 0.45 + archH * 0.25, span / segs + 0.14, bx, archH + 0.12, bz, matMarbleBright, true, true)
    }
    for (const side of [-1, 1]) {
      for (let s = 0; s <= 6; s++) {
        const t = s / 6
        const bz = 49.2 - t * 10.4
        const archH = Math.sin(t * Math.PI) * 1.35
        addBox(proceduralAxisShell, 0.34, 1.15, 0.34, bx + side * (bw / 2 - 0.15), archH + 0.65, bz, matMarbleBright)
      }
    }
  })

  // ===== 7. 太和门 (Gate of Supreme Harmony, z = +22) =====
  addContactShadow(proceduralAxisShell, 54, 22, 0, 0, 22, 0.45)
  addBox(proceduralAxisShell, 48, 1.8, 16, 0, 0.9, 22, matMarble)
  addBalustradeRow(proceduralAxisShell, -24, 30, -6.5, 30, 1.8, 3.6)
  addBalustradeRow(proceduralAxisShell, 6.5, 30, 24, 30, 1.8, 3.6)
  addBalustradeRow(proceduralAxisShell, -24, 14, -6.5, 14, 1.8, 3.6)
  addBalustradeRow(proceduralAxisShell, 6.5, 14, 24, 14, 1.8, 3.6)
  addStaircase(0, 33.8, 30.0, 0, 1.8, 12.2, true)
  addStaircase(0, 10.2, 14.0, 0, 1.8, 12.2, true)

  const taiheGateGroup = buildPalaceHall({
    name: 'GateOfSupremeHarmony',
    plaque: '太和门',
    x: 0,
    y: 1.8,
    z: 22,
    width: 38,
    depth: 13.5,
    wallHeight: 6.4,
    doubleEave: true,
    roofHeight: 4.8,
    colCountX: 9,
    colCountZ: 4,
    openCenterPassage: true,
    ornateRidges: true
  })
  slotManager.registerSlot(
    {
      id: 'taihe-gate',
      label: '太和门',
      category: 'landmark',
      defaultPath: '/models/palace/taihe-gate.glb',
      anchor: { x: 0, y: 1.8, z: 22 },
      targetHeight: 19.28,
      maxFootprint: 46.5,
      rotationY: 0,
      recommendedSource: 'Blender 精雕九间重檐歇山太和门',
      promptHint: 'Gate of Supreme Harmony Taihemen Forbidden City, nine-bay double-eave xieshan yellow glazed roof with open central imperial passage'
    },
    proceduralRoot,
    taiheGateGroup
  )

  addBox(proceduralRoot, 28, 6.0, 2.2, -38, 3.0, 22, matCrimsonWall)
  addBox(proceduralRoot, 28, 6.0, 2.2, 38, 3.0, 22, matCrimsonWall)
  addBox(proceduralRoot, 28.4, 0.9, 3.2, -38, 6.3, 22, matRoof)
  addBox(proceduralRoot, 28.4, 0.9, 3.2, 38, 6.3, 22, matRoof)

  // Pair of Bronze Guardian Lions (太和门铜狮) — Registered as Replaceable GLB Slots!
  for (const side of [-1, 1]) {
    const lx = side * 11.5
    addContactShadow(proceduralAxisShell, 3.6, 4.2, lx, 0, 32.5, 0.5)
    addBox(proceduralAxisShell, 2.2, 1.6, 2.8, lx, 0.8, 32.5, matMarbleBright)

    const lionFallback = new THREE.Group()
    lionFallback.position.set(lx, 1.6, 32.5)
    proceduralRoot.add(lionFallback)

    // Sculpted bronze guardian lion fallback
    const chest = new THREE.Mesh(track(new THREE.CylinderGeometry(0.58, 0.72, 1.45, 14)), matBronze)
    chest.position.set(0, 0.85, 0.12)
    chest.rotation.x = 0.16
    chest.castShadow = true
    lionFallback.add(chest)

    const haunch = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 14, 10)), matBronze)
    haunch.position.set(0, 0.62, -0.42)
    haunch.scale.set(0.95, 0.88, 1.15)
    haunch.castShadow = true
    lionFallback.add(haunch)

    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.56, 16, 12)), matBronze)
    head.position.set(0, 1.85, 0.42)
    head.castShadow = true
    lionFallback.add(head)

    // Lion mane ruff & embroidered ball / cub
    const mane = new THREE.Mesh(track(new THREE.TorusGeometry(0.52, 0.18, 10, 18)), matGold)
    mane.position.set(0, 1.8, 0.22)
    lionFallback.add(mane)

    const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 12, 10)), matGold)
    orb.position.set(side * -0.4, 0.34, 0.78)
    lionFallback.add(orb)

    slotManager.registerSlot(
      {
        id: side < 0 ? 'bronze-lion-west' : 'bronze-lion-east',
        label: side < 0 ? '太和门西铜狮' : '太和门东铜狮',
        category: 'prop',
        defaultPath: side < 0 ? '/models/palace/bronze-lion-west.glb' : '/models/palace/bronze-lion-east.glb',
        anchor: { x: lx, y: 1.6, z: 32.5 },
        targetHeight: 2.68,
        maxFootprint: 2.4,
        rotationY: 0,
        recommendedSource: 'Sketchfab 免费扫描件 或 混元3D / Tripo 图生3D',
        promptHint: 'Chinese imperial bronze guardian lion statue from Forbidden City Taihe Gate, antique gilded bronze patina, museum quality PBR 3D scan'
      },
      proceduralRoot,
      lionFallback
    )

    addCollider(lx - 1.4, lx + 1.4, 30.8, 34.2, 5, '太和门铜狮')
  }

  addCollider(-24, -4.0, 15.5, 28.5, 20, '太和门西侧')
  addCollider(4.0, 24, 15.5, 28.5, 20, '太和门东侧')
  addCollider(-55, -24, 20.5, 23.5, 10, '太和门西连墙')
  addCollider(24, 55, 20.5, 23.5, 10, '太和门东连墙')

  // ===== 8. 太和广场东西庑房 (Tiren Pavilion & Hongyi Pavilion, x = ±58) =====
  for (const side of [-1, 1]) {
    const wx = side * 58
    addContactShadow(proceduralRoot, 15, 92, wx, 0, -24, 0.42)
    addBox(proceduralRoot, 9.5, 5.2, 86, wx, 2.6, -24, matCrimsonWall)
    const galleryRoof = new THREE.Mesh(track(createHipRoofGeometry(89, 12.2, 80, 3.2, 0.35)), matRoof)
    galleryRoof.rotation.y = Math.PI / 2
    galleryRoof.position.set(wx, 5.3, -24)
    galleryRoof.castShadow = true
    proceduralRoot.add(galleryRoof)

    const pav = buildPalaceHall({
      name: side > 0 ? 'TirenPavilion' : 'HongyiPavilion',
      x: wx,
      y: 0.6,
      z: -12,
      width: 24,
      depth: 12,
      wallHeight: 6.2,
      doubleEave: true,
      roofHeight: 4.2,
      colCountX: 7,
      colCountZ: 3
    })
    pav.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2

    for (let gz = -48; gz <= 4; gz += 13) {
      const vat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.58, 1.15, 16)), matGold)
      vat.position.set(wx - side * 7.2, 0.65, gz)
      vat.castShadow = true
      proceduralRoot.add(vat)
      addContactShadow(proceduralRoot, 2.2, 2.2, wx - side * 7.2, 0, gz, 0.45)
    }

    addCollider(wx - 7.5, wx + 7.5, -69, 21, 18, side > 0 ? '体仁阁东庑' : '弘义阁西庑')
  }

  // ===== 9. 工字形三层汉白玉须弥座台基 (y = 0 -> 5.4m) =====
  const addThreeTierBlock = (x: number, z: number, topW: number, topD: number) => {
    addContactShadow(proceduralAxisShell, topW + 13, topD + 13, x, 0, z, 0.46)
    addBox(proceduralAxisShell, topW + 8, 1.8, topD + 8, x, 0.9, z, matMarble)
    addBox(proceduralAxisShell, topW + 4, 1.8, topD + 4, x, 2.7, z, matMarble)
    addBox(proceduralAxisShell, topW, 1.8, topD, x, 4.5, z, matMarbleBright)
  }

  addThreeTierBlock(0, -45, 54, 28)
  addThreeTierBlock(0, -72, 32, 28)
  addThreeTierBlock(0, -97, 46, 24)

  addBalustradeRow(proceduralAxisShell, -27, -31.1, -11.2, -31.1, 5.4, 3.4)
  addBalustradeRow(proceduralAxisShell, 11.2, -31.1, 27, -31.1, 5.4, 3.4)
  addBalustradeRow(proceduralAxisShell, -26.8, -31.1, -26.8, -58.8, 5.4, 3.6)
  addBalustradeRow(proceduralAxisShell, 26.8, -31.1, 26.8, -58.8, 5.4, 3.6)
  addBalustradeRow(proceduralAxisShell, -15.8, -58.8, -15.8, -85.0, 5.4, 3.6)
  addBalustradeRow(proceduralAxisShell, 15.8, -58.8, 15.8, -85.0, 5.4, 3.6)
  addBalustradeRow(proceduralAxisShell, -22.8, -85.0, -22.8, -108.8, 5.4, 3.6)
  addBalustradeRow(proceduralAxisShell, 22.8, -85.0, 22.8, -108.8, 5.4, 3.6)
  addBalustradeRow(proceduralAxisShell, -22.8, -108.8, -8.2, -108.8, 5.4, 3.4)
  addBalustradeRow(proceduralAxisShell, 8.2, -108.8, 22.8, -108.8, 5.4, 3.4)

  addBalustradeRow(proceduralAxisShell, -31, -27.2, -11.5, -27.2, 1.8, 3.8)
  addBalustradeRow(proceduralAxisShell, 11.5, -27.2, 31, -27.2, 1.8, 3.8)
  addBalustradeRow(proceduralAxisShell, -29, -29.2, -11.5, -29.2, 3.6, 3.8)
  addBalustradeRow(proceduralAxisShell, 11.5, -29.2, 29, -29.2, 3.6, 3.8)

  addStaircase(0, -21.0, -31.0, 0, 5.4, 21.6, true)
  addStaircase(0, -117.5, -109.0, 0, 5.4, 15.6, true)

  // ===== 10. 太和殿 · 中和殿 · 保和殿 (All Registered as Replaceable GLB Slots!) =====
  const taiheHallGroup = buildPalaceHall({
    name: 'HallOfSupremeHarmony',
    plaque: '太和殿',
    x: 0,
    y: 5.4,
    z: -46,
    width: 44,
    depth: 21,
    wallHeight: 9.2,
    doubleEave: true,
    roofHeight: 6.8,
    colCountX: 11,
    colCountZ: 5,
    ornateRidges: true
  })
  slotManager.registerSlot(
    {
      id: 'taihe-hall',
      label: '太和殿主殿',
      category: 'landmark',
      defaultPath: '/models/palace/taihe-hall.glb',
      anchor: { x: 0, y: 5.4, z: -46 },
      targetHeight: 25.0,
      maxFootprint: 53.6,
      rotationY: 0,
      recommendedSource: 'Sketchfab 故宫太和殿高精度建筑模型 或 Tripo / 混元3D',
      promptHint: 'Hall of Supreme Harmony Taihedian in Beijing Forbidden City, double-eave yellow glazed tile hip roof with upturned corners, red columns, Hexi painted dougong brackets, photorealistic architectural 3D model'
    },
    proceduralRoot,
    taiheHallGroup
  )
  addCollider(-22.2, 22.2, -56.6, -35.4, 30, '太和殿')

  // Ceremonial terrace artifacts on Taihe moon terrace (y = 5.4m, z = -33)
  const terracePropsFallback = new THREE.Group()
  terracePropsFallback.name = 'TaiheTerracePropsFallback'
  proceduralRoot.add(terracePropsFallback)

  addBox(terracePropsFallback, 1.8, 1.2, 1.8, 14.5, 6.0, -33.0, matMarbleBright)
  const sundialDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 22)), matMarbleBright)
  sundialDisc.position.set(14.5, 7.1, -33.0)
  sundialDisc.rotation.x = Math.PI / 4
  terracePropsFallback.add(sundialDisc)

  addBox(terracePropsFallback, 2.0, 1.2, 2.0, -14.5, 6.0, -33.0, matMarbleBright)
  addBox(terracePropsFallback, 1.35, 1.6, 1.35, -14.5, 7.4, -33.0, matGold)

  for (const side of [-1, 1]) {
    addBox(terracePropsFallback, 1.5, 1.0, 1.5, side * 9.5, 5.9, -32.8, matMarbleBright)
    const statue = new THREE.Mesh(track(new THREE.CylinderGeometry(0.25, 0.48, 1.8, 14)), matBronze)
    statue.position.set(side * 9.5, 7.3, -32.8)
    statue.castShadow = true
    terracePropsFallback.add(statue)
  }
  for (const bx of [-18, -6, 6, 18]) {
    const censer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.42, 1.2, 16)), matBronze)
    censer.position.set(bx, 6.0, -31.8)
    censer.castShadow = true
    terracePropsFallback.add(censer)
  }

  slotManager.registerSlot(
    {
      id: 'taihe-terrace-props',
      label: '太和殿月台仪仗（日晷/嘉量/铜龟鹤/铜鼎）',
      category: 'prop',
      defaultPath: '/models/palace/taihe-terrace-props.glb',
      anchor: { x: 0, y: 5.4, z: -32.49 },
      targetHeight: 3.95,
      maxFootprint: 38.0,
      rotationY: 0,
      recommendedSource: 'Blender 精雕日晷、嘉量亭、铜鹤、铜龟与鎏金大铜鼎',
      promptHint: 'Forbidden City Taihe Hall moon terrace imperial bronze cranes, tortoises, sundial, Jialiang measure pavilion and gilded tripod censers'
    },
    proceduralRoot,
    terracePropsFallback
  )

  const zhongheHallGroup = buildPalaceHall({
    name: 'HallOfCentralHarmony',
    plaque: '中和殿',
    x: 0,
    y: 5.4,
    z: -74,
    width: 16,
    depth: 16,
    wallHeight: 6.4,
    pyramidal: true,
    roofHeight: 6.2,
    colCountX: 5,
    colCountZ: 5,
    ornateRidges: true
  })
  slotManager.registerSlot(
    {
      id: 'zhonghe-hall',
      label: '中和殿',
      category: 'landmark',
      defaultPath: '/models/palace/zhonghe-hall.glb',
      anchor: { x: 0, y: 5.4, z: -74 },
      targetHeight: 17.62,
      maxFootprint: 24.0,
      rotationY: 0,
      recommendedSource: 'Sketchfab 古建攒尖顶亭殿 或 Tripo / 混元3D',
      promptHint: 'Hall of Central Harmony Zhonghedian Forbidden City, square Chinese imperial pavilion with yellow glazed pyramidal roof and gilded lotus finial, photorealistic PBR architecture'
    },
    proceduralRoot,
    zhongheHallGroup
  )
  addCollider(-8.2, 8.2, -82.2, -65.8, 25, '中和殿')

  const baoheHallGroup = buildPalaceHall({
    name: 'HallOfPreservingHarmony',
    plaque: '保和殿',
    x: 0,
    y: 5.4,
    z: -98,
    width: 34,
    depth: 16.5,
    wallHeight: 7.4,
    doubleEave: true,
    roofHeight: 5.4,
    colCountX: 9,
    colCountZ: 4,
    ornateRidges: true
  })
  slotManager.registerSlot(
    {
      id: 'baohe-hall',
      label: '保和殿',
      category: 'landmark',
      defaultPath: '/models/palace/baohe-hall.glb',
      anchor: { x: 0, y: 5.4, z: -98 },
      targetHeight: 22.2,
      maxFootprint: 43.2,
      rotationY: 0,
      recommendedSource: 'Sketchfab 故宫古建筑群 或 Tripo / 混元3D',
      promptHint: 'Hall of Preserving Harmony Baohedian Forbidden City, double-eave yellow glazed Chinese palace hall, vermilion lacquer columns and ornate gold eaves'
    },
    proceduralRoot,
    baoheHallGroup
  )
  addCollider(-17.2, 17.2, -106.4, -89.6, 28, '保和殿')

  // ===== 11. Outer Imperial Enclosure Walls & Four Corner Watchtowers =====
  const wallH = 8.4
  const wallT = 3.2
  addBox(proceduralRoot, wallT, wallH, 226, -84, wallH / 2, -13, matCrimsonWall)
  addBox(proceduralRoot, wallT, wallH, 226, 84, wallH / 2, -13, matCrimsonWall)
  addBox(proceduralRoot, 171, wallH, wallT, 0, wallH / 2, -125, matCrimsonWall)
  addBox(proceduralRoot, 46, wallH, wallT, -62, wallH / 2, 98, matCrimsonWall)
  addBox(proceduralRoot, 46, wallH, wallT, 62, wallH / 2, 98, matCrimsonWall)

  addBox(proceduralRoot, wallT + 0.8, 1.1, 226.4, -84, wallH + 0.55, -13, matRoof, false)
  addBox(proceduralRoot, wallT + 0.8, 1.1, 226.4, 84, wallH + 0.55, -13, matRoof, false)
  addBox(proceduralRoot, 171.6, 1.1, wallT + 0.8, 0, wallH + 0.55, -125, matRoof, false)
  addBox(proceduralRoot, 46.6, 1.1, wallT + 0.8, -62, wallH + 0.55, 98, matRoof, false)
  addBox(proceduralRoot, 46.6, 1.1, wallT + 0.8, 62, wallH + 0.55, 98, matRoof, false)

  const cornerCoords: [number, number][] = [
    [-84, 98],
    [84, 98],
    [-84, -125],
    [84, -125]
  ]
  for (const [cx, cz] of cornerCoords) {
    addBox(proceduralRoot, 11, wallH + 0.4, 11, cx, (wallH + 0.4) / 2, cz, matCrimsonWall)
    buildPalaceHall({
      name: `CornerTower_${cx}_${cz}`,
      x: cx,
      y: wallH + 0.4,
      z: cz,
      width: 9.4,
      depth: 9.4,
      wallHeight: 4.5,
      pyramidal: true,
      roofHeight: 5.5,
      colCountX: 4,
      colCountZ: 4
    })
  }

  const cypressCoords: [number, number, number][] = [
    [-68, 62, 1.1], [-72, 50, 1.0], [-66, 36, 1.2],
    [68, 62, 1.05], [72, 50, 1.15], [66, 36, 0.95],
    [-46, -114, 1.2], [-34, -118, 1.05], [34, -118, 1.1], [46, -114, 1.25],
    [-58, -96, 1.15], [58, -96, 1.1]
  ]
  const trunkGeom = track(new THREE.CylinderGeometry(0.45, 0.62, 3.6, 8))
  const crownLowGeom = track(new THREE.ConeGeometry(3.2, 5.5, 10))
  const crownTopGeom = track(new THREE.ConeGeometry(2.2, 4.4, 10))
  for (const [tx, tz, sc] of cypressCoords) {
    const tree = new THREE.Group()
    tree.position.set(tx, 0, tz)
    tree.scale.setScalar(sc)
    addContactShadow(tree, 6.5, 6.5, 0, 0, 0, 0.4)
    const trunk = new THREE.Mesh(trunkGeom, matTrunk)
    trunk.position.y = 1.8
    trunk.castShadow = true
    tree.add(trunk)
    const c1 = new THREE.Mesh(crownLowGeom, matCypress)
    c1.position.y = 5.4
    c1.castShadow = true
    tree.add(c1)
    const c2 = new THREE.Mesh(crownTopGeom, matCypress)
    c2.position.y = 8.4
    c2.castShadow = true
    tree.add(c2)
    proceduralRoot.add(tree)
  }

  // Palace lanterns with soft bloom-ready halos & warm dusk PointLights
  const lanternGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffdf8e,
      emissive: new THREE.Color(0xff9830),
      emissiveIntensity: 0.28,
      roughness: 0.25
    })
  )
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: 0xffaa44,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  for (const lz of [60, 34, 6, -14]) {
    for (const side of [-1, 1]) {
      const lx = side * 6.2
      addBox(proceduralRoot, 0.24, 3.2, 0.24, lx, 1.6, lz, matDarkTrim, false)
      const lamp = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.78, 0.62)), lanternGlowMat)
      lamp.position.set(lx, 3.35, lz)
      proceduralRoot.add(lamp)

      const halo = new THREE.Sprite(haloMat)
      halo.position.set(lx, 3.35, lz)
      halo.scale.set(3.2, 3.2, 1)
      proceduralRoot.add(halo)
      lanternHaloSprites.push(halo)
    }
    if (lz === 6 || lz === -14) {
      const pl = new THREE.PointLight(0xff9a38, 0, 24, 1.5)
      pl.position.set(0, 4.2, lz)
      scene.add(pl)
      duskLanternLights.push(pl)
    }
  }

  // ===== 12. Interactive 3D Landmark Hotspots & Static Terrace Colliders =====
  const hotspots = buildHotspotMarkers(scene, hotspotData, tracker, PALACE_HOTSPOT_THEME)
  colliders.push(...PALACE_TERRACE_COLLIDERS)

  // ===== 13. Physical Sky + IBL + Lighting Preset Switcher =====
  let lastLightingPreset: LightingPreset = 'noon'

  const applyLighting = (preset: LightingPreset) => {
    lastLightingPreset = preset
    const sample = envRig.applyPreset(preset)
    sunLight.position.copy(sample.sunDirection).multiplyScalar(155)
    sunLight.color.setHex(sample.sunColorHex)
    scene.fog = new THREE.FogExp2(sample.fogColorHex, sample.fogDensity)

    if (preset === 'morning') {
      sunLight.intensity = 1.85
      hemiLight.color.setHex(0xc8dcf5)
      hemiLight.groundColor.setHex(0x8c735b)
      hemiLight.intensity = 0.42
      fillLight.color.setHex(0xc4daf5)
      fillLight.intensity = 0.25
      lanternGlowMat.emissiveIntensity = 0.65
      haloMat.opacity = 0.25
      duskLanternLights.forEach((l) => (l.intensity = 4))
      matDoors.emissive.setHex(0x281406)
      matDoors.emissiveIntensity = 0.22
    } else if (preset === 'sunset') {
      sunLight.intensity = 2.15
      hemiLight.color.setHex(0xde9e8a)
      hemiLight.groundColor.setHex(0x4b332f)
      hemiLight.intensity = 0.36
      fillLight.color.setHex(0x7c74b0)
      fillLight.intensity = 0.24
      lanternGlowMat.emissiveIntensity = 2.1
      haloMat.opacity = 0.56
      duskLanternLights.forEach((l) => (l.intensity = 14))
      matDoors.emissive.setHex(0x7a3e10)
      matDoors.emissiveIntensity = 0.55
    } else {
      sunLight.intensity = 1.95
      hemiLight.color.setHex(0xd2e7ff)
      hemiLight.groundColor.setHex(0x968570)
      hemiLight.intensity = 0.44
      fillLight.color.setHex(0xb8d4ff)
      fillLight.intensity = 0.24
      lanternGlowMat.emissiveIntensity = 0.2
      haloMat.opacity = 0.08
      duskLanternLights.forEach((l) => (l.intensity = 0))
      matDoors.emissive.setHex(0x000000)
      matDoors.emissiveIntensity = 0
    }

    bakedSession.sync()
  }

  // ===== 14. Blender Cycles Dual-UV Baked GI Imperial Axis =====
  const bakedSession = createBakedLightmapSession({
    label: 'Blender Cycles 2K 紫禁城中轴烘焙',
    glbUrl: '/models/baked/palace-axis.glb',
    lightMapUrl: '/models/baked/palace-axis-lightmap.webp',
    initialIntensity: 1.35,
    materialMap: createPalaceBakedMaterialMap(tracker),
    mountTarget: proceduralRoot,
    proceduralShell: proceduralAxisShell,
    logTag: 'ForbiddenCityScene',
    getEffectiveIntensity: (base) => {
      if (lastLightingPreset === 'sunset') return base * 0.62
      if (lastLightingPreset === 'morning') return base * 0.88
      return base
    },
    onSyncActiveLighting: (active) => {
      if (!active) return
      if (lastLightingPreset === 'sunset') {
        hemiLight.intensity = 0.26
        sunLight.intensity = 1.75
      } else if (lastLightingPreset === 'morning') {
        hemiLight.intensity = 0.3
        sunLight.intensity = 1.55
      } else {
        hemiLight.intensity = 0.3
        sunLight.intensity = 1.62
      }
    },
    onReapplyLighting: () => applyLighting(lastLightingPreset)
  })

  // ===== 15. Optional External GLB Override + Manifest Auto-Load =====
  const loadCustomGlb = createCustomGlbLoader({
    customContainer: customModelContainer,
    proceduralRoot,
    targetSpan: 140,
    offsetZ: -20,
    logLabel: 'Forbidden City'
  })

  const manifestPromise = slotManager.loadFromManifest('PALACE_MUSEUM')
  const whenReady = Promise.allSettled([bakedSession.readyPromise, manifestPromise]).then(() => undefined)

  // ===== 16. Per-frame Ambient Animations =====
  const update = (delta: number, elapsed: number) => {
    animateHotspotMarkers(hotspots, elapsed, 2.1, 0.42, 0.9, 1.1)
    envRig.update(elapsed)
    waterNormalTex.offset.x = (waterNormalTex.offset.x + delta * 0.045) % 1
    waterNormalTex.offset.y = (waterNormalTex.offset.y + delta * 0.022) % 1
    const pulse = 1 + Math.sin(elapsed * 2.4) * 0.08
    for (let i = 0; i < lanternHaloSprites.length; i++) {
      lanternHaloSprites[i].scale.set(3.2 * pulse, 3.2 * pulse, 1)
    }
  }

  const dispose = () => {
    bakedSession.dispose()
    slotManager.dispose()
    envRig.dispose()
    tracker.disposeAll()
  }

  return {
    scene,
    meta: PALACE_META,
    worldBounds: PALACE_WORLD_BOUNDS,
    spawnPoint: PALACE_SPAWN_POINT,
    colliders,
    presets: PALACE_PRESETS,
    hotspots,
    zones: PALACE_ZONES,
    slotController: slotManager,
    bakedLightmap: bakedSession.controller,
    whenReady,
    getGroundHeight: getPalaceGroundHeight,
    getZoneName: getPalaceZoneName,
    applyLighting,
    loadCustomGlb,
    loadCustomHdri: (url: string) => envRig.loadCustomHdri(url),
    update,
    dispose
  }
}
