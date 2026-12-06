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
  createCourtyardBrickTexture,
  createDoorLatticeTexture,
  createGlazedTileTexture,
  createHexiPaintingTexture,
  createMarbleTexture,
  createPalaceWallTexture,
  createPlaqueTexture,
  createSkyDomeTexture
} from '../textures'

/**
 * Builds a pitched rectangular Chinese hip roof (庑殿顶) with gently flared eaves
 * and proper UV mapping so golden glazed roof tiles run straight down each slope.
 */
function createHipRoofGeometry(
  baseWidth: number,
  baseDepth: number,
  ridgeLength: number,
  height: number
): THREE.BufferGeometry {
  const hw = baseWidth / 2
  const hd = baseDepth / 2
  const hr = Math.max(0.05, Math.min(ridgeLength / 2, hw - 0.5))

  // 4 bottom corners & 2 top ridge endpoints
  const fl = [-hw, 0, hd]
  const fr = [hw, 0, hd]
  const br = [hw, 0, -hd]
  const bl = [-hw, 0, -hd]
  const rl = [-hr, height, 0]
  const rr = [hr, height, 0]

  const positions: number[] = []
  const uvs: number[] = []

  const pushTri = (a: number[], b: number[], c: number[], ua: [number, number], ub: [number, number], uc: [number, number]) => {
    positions.push(...a, ...b, ...c)
    uvs.push(...ua, ...ub, ...uc)
  }

  const uW = baseWidth / 6
  const uD = baseDepth / 6
  const uR = (ridgeLength / baseWidth) * uW
  const uPad = (uW - uR) / 2

  // Front slope (+Z): fl -> fr -> rr -> rl
  pushTri(fl, fr, rr, [0, 0], [uW, 0], [uW - uPad, uD * 0.65])
  pushTri(fl, rr, rl, [0, 0], [uW - uPad, uD * 0.65], [uPad, uD * 0.65])

  // Back slope (-Z): br -> bl -> rl -> rr
  pushTri(br, bl, rl, [0, 0], [uW, 0], [uW - uPad, uD * 0.65])
  pushTri(br, rl, rr, [0, 0], [uW - uPad, uD * 0.65], [uPad, uD * 0.65])

  // Right slope (+X): fr -> br -> rr
  pushTri(fr, br, rr, [0, 0], [uD, 0], [uD / 2, uD * 0.65])

  // Left slope (-X): bl -> fl -> rl
  pushTri(bl, fl, rl, [0, 0], [uD, 0], [uD / 2, uD * 0.65])

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geom.computeVertexNormals()
  return geom
}

/**
 * Builds a 4-sided pyramidal Chinese pavilion roof (四角攒尖顶).
 */
function createPyramidRoofGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  return createHipRoofGeometry(width, depth, 0.2, height)
}

export function createForbiddenCityScene(hotspotData: VirtualTourHotspotVO[]): VirtualSceneHandle {
  const scene = new THREE.Scene()
  const disposables: Array<{ dispose: () => void }> = []
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj)
    return obj
  }

  // ===== Shared Procedural PBR Textures & Materials =====
  const tileTex = track(createGlazedTileTexture(1, 1))
  const wallTex = track(createPalaceWallTexture(4, 2))
  const brickTex = track(createCourtyardBrickTexture(44, 58))
  const marbleTex = track(createMarbleTexture(5, 2))
  const hexiTex = track(createHexiPaintingTexture(10, 1))
  const doorTex = track(createDoorLatticeTexture(7, 1))

  const matRoof = track(
    new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.34,
      metalness: 0.18,
      side: THREE.DoubleSide
    })
  )
  const matGold = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6b94c,
      roughness: 0.28,
      metalness: 0.72
    })
  )
  const matCrimsonWall = track(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.84,
      metalness: 0.02
    })
  )
  const matPillar = track(
    new THREE.MeshStandardMaterial({
      color: 0x99231b,
      roughness: 0.42,
      metalness: 0.08
    })
  )
  const matMarble = track(
    new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.62,
      metalness: 0.03
    })
  )
  const matMarbleBright = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4eee2,
      roughness: 0.55,
      metalness: 0.04
    })
  )
  const matImperialPath = track(
    new THREE.MeshStandardMaterial({
      color: 0xded5c5,
      roughness: 0.72,
      metalness: 0.02
    })
  )
  const matHexi = track(
    new THREE.MeshStandardMaterial({
      map: hexiTex,
      roughness: 0.55,
      metalness: 0.12
    })
  )
  const matDoors = track(
    new THREE.MeshStandardMaterial({
      map: doorTex,
      roughness: 0.52,
      metalness: 0.06,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0
    })
  )
  const matBronze = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c4a2e,
      roughness: 0.38,
      metalness: 0.75
    })
  )
  const matWater = track(
    new THREE.MeshStandardMaterial({
      color: 0x2d6b6e,
      roughness: 0.14,
      metalness: 0.35
    })
  )
  const matCypress = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c4a2e,
      roughness: 0.9,
      metalness: 0.0
    })
  )
  const matTrunk = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b382a,
      roughness: 0.92
    })
  )
  const matGround = track(
    new THREE.MeshStandardMaterial({
      map: brickTex,
      roughness: 0.88,
      metalness: 0.02
    })
  )
  const matDarkTrim = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a2420,
      roughness: 0.75
    })
  )

  const proceduralRoot = new THREE.Group()
  proceduralRoot.name = 'ForbiddenCityProceduralRoot'
  scene.add(proceduralRoot)

  const customModelContainer = new THREE.Group()
  customModelContainer.name = 'CustomGlbModelContainer'
  scene.add(customModelContainer)

  const colliders: ColliderBox[] = []
  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, maxY = 20, label?: string) => {
    colliders.push({ minX, maxX, minZ, maxZ, maxY, label })
  }

  // ===== Sky Dome & Lighting =====
  let skyTex = track(createSkyDomeTexture('noon'))
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false
    })
  )
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(420, 32, 24)), skyMat)
  scene.add(skyDome)

  const hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x8f7d65, 0.85)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.2)
  sunLight.position.set(85, 115, 70)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 10
  sunLight.shadow.camera.far = 360
  sunLight.shadow.camera.left = -135
  sunLight.shadow.camera.right = 135
  sunLight.shadow.camera.top = 145
  sunLight.shadow.camera.bottom = -145
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)

  const fillLight = new THREE.DirectionalLight(0xb8d4ff, 0.45)
  fillLight.position.set(-70, 50, -60)
  scene.add(fillLight)

  scene.fog = new THREE.FogExp2(0xdce5ec, 0.0022)

  // ===== Helper Builders =====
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
        roughness: 0.35,
        metalness: 0.25
      })
    )
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(width, height, 0.22)), mat)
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

    // Rail panel
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.92, length)), matMarbleBright)
    rail.position.set((x1 + x2) / 2, baseY + 0.46, (z1 + z2) / 2)
    rail.rotation.y = angle
    rail.castShadow = true
    rail.receiveShadow = true
    parent.add(rail)

    // Carved望柱 posts
    const count = Math.max(2, Math.floor(length / step) + 1)
    const postGeom = track(new THREE.BoxGeometry(0.42, 1.32, 0.42))
    const capGeom = track(new THREE.SphereGeometry(0.22, 8, 6))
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
   * Builds a classic imperial wooden hall with columns, lattice doors, Hexi painted frieze,
   * single or double-eave golden hip/pyramid roof, ridge beam & chiwen dragons.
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
  }) => {
    const group = new THREE.Group()
    group.name = opts.name
    group.position.set(opts.x, opts.y, opts.z)
    proceduralRoot.add(group)

    const { width, depth, wallHeight } = opts
    const roofH = opts.roofHeight ?? (opts.doubleEave ? 6.6 : 4.6)

    // Main hall core body
    if (opts.openCenterPassage) {
      const sideW = (width - 8.4) / 2
      addBox(group, sideW, wallHeight, depth - 2.6, -(4.2 + sideW / 2), wallHeight / 2, 0, matCrimsonWall)
      addBox(group, sideW, wallHeight, depth - 2.6, 4.2 + sideW / 2, wallHeight / 2, 0, matCrimsonWall)
      // Upper lintel spanning central passage
      addBox(group, 8.8, 2.2, depth - 2.6, 0, wallHeight - 1.1, 0, matCrimsonWall)
    } else {
      // Recessed main body with door panels front & back
      addBox(group, width - 2.6, wallHeight, depth - 2.8, 0, wallHeight / 2, 0, matCrimsonWall)
      // Front & rear lattice doors
      addBox(group, width - 6.0, wallHeight - 1.2, 0.3, 0, (wallHeight - 1.2) / 2, (depth - 2.7) / 2 + 0.08, matDoors)
      addBox(group, width - 6.0, wallHeight - 1.2, 0.3, 0, (wallHeight - 1.2) / 2, -(depth - 2.7) / 2 - 0.08, matDoors)
    }

    // Perimeter vermilion lacquered columns (朱漆大柱)
    const cx = opts.colCountX ?? Math.max(4, Math.round(width / 4.2))
    const cz = opts.colCountZ ?? Math.max(3, Math.round(depth / 4.8))
    const pillarGeom = track(new THREE.CylinderGeometry(0.36, 0.4, wallHeight, 10))
    const plinthGeom = track(new THREE.CylinderGeometry(0.54, 0.62, 0.42, 10))

    const addPillar = (px: number, pz: number) => {
      const col = new THREE.Mesh(pillarGeom, matPillar)
      col.position.set(px, wallHeight / 2, pz)
      col.castShadow = true
      group.add(col)

      const plinth = new THREE.Mesh(plinthGeom, matMarbleBright)
      plinth.position.set(px, 0.21, pz)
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

    // Hexi painted architrave & dougong band (和玺彩绘额枋)
    addBox(group, width + 0.6, 1.35, depth + 0.6, 0, wallHeight + 0.45, 0, matHexi)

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

      // Gilded lotus finial (鎏金宝顶)
      const spireBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 1.35, 0.8, 12)), matGold)
      spireBase.position.y = wallHeight + 1.0 + roofH + 0.2
      group.add(spireBase)
      const spireOrb = new THREE.Mesh(track(new THREE.SphereGeometry(0.85, 14, 12)), matGold)
      spireOrb.position.y = wallHeight + 1.0 + roofH + 1.3
      group.add(spireOrb)
      const spireTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.42, 1.5, 10)), matGold)
      spireTip.position.y = wallHeight + 1.0 + roofH + 2.5
      group.add(spireTip)
    } else if (opts.doubleEave) {
      // Lower eave skirt (下檐)
      const lowerW = width + 5.8
      const lowerD = depth + 5.6
      const lowerH = 2.6
      const lowerRoof = new THREE.Mesh(
        track(createHipRoofGeometry(lowerW, lowerD, width * 0.78, lowerH)),
        matRoof
      )
      lowerRoof.position.y = wallHeight + 0.9
      lowerRoof.castShadow = true
      lowerRoof.receiveShadow = true
      group.add(lowerRoof)

      // Clerestory painted frieze between lower & upper eaves
      const upperBaseY = wallHeight + 2.6
      addBox(group, width * 0.84, 2.2, depth * 0.76, 0, upperBaseY + 0.9, 0, matHexi)

      // Upper grand hip roof (上檐重檐庑殿顶)
      const upperW = width * 0.92 + 3.2
      const upperD = depth * 0.84 + 3.0
      const ridgeLen = width * 0.56
      const upperRoof = new THREE.Mesh(
        track(createHipRoofGeometry(upperW, upperD, ridgeLen, roofH)),
        matRoof
      )
      upperRoof.position.y = upperBaseY + 1.8
      upperRoof.castShadow = true
      upperRoof.receiveShadow = true
      group.add(upperRoof)

      // Ridge beam (正脊) + Chiwen finials (鸱吻)
      const ridgeY = upperBaseY + 1.8 + roofH
      addBox(group, ridgeLen + 0.8, 0.72, 0.58, 0, ridgeY + 0.2, 0, matGold, false)
      addBox(group, 0.95, 1.85, 0.72, -ridgeLen / 2 - 0.1, ridgeY + 0.85, 0, matGold, false)
      addBox(group, 0.95, 1.85, 0.72, ridgeLen / 2 + 0.1, ridgeY + 0.85, 0, matGold, false)
    } else {
      const ridgeLen = width * 0.62
      const roof = new THREE.Mesh(
        track(createHipRoofGeometry(width + 4.4, depth + 4.2, ridgeLen, roofH)),
        matRoof
      )
      roof.position.y = wallHeight + 0.9
      roof.castShadow = true
      roof.receiveShadow = true
      group.add(roof)

      const ridgeY = wallHeight + 0.9 + roofH
      addBox(group, ridgeLen + 0.6, 0.55, 0.45, 0, ridgeY + 0.15, 0, matGold, false)
      addBox(group, 0.7, 1.3, 0.55, -ridgeLen / 2, ridgeY + 0.55, 0, matGold, false)
      addBox(group, 0.7, 1.3, 0.55, ridgeLen / 2, ridgeY + 0.55, 0, matGold, false)
    }

    // Golden signboard plaque facing south (+Z)
    if (opts.plaque) {
      addPlaque(group, opts.plaque, 0, wallHeight + 0.35, depth / 2 + 0.5, Math.min(4.6, width * 0.18), 1.9)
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
      addBox(proceduralRoot, width, sh, Math.abs(dz) + 0.08, x, yBottom + sh / 2, sz, matMarble, true, true)
    }

    // Side cheek walls (礓礤护栏)
    const length = Math.hypot(zTop - zBottom, yTop - yBottom)
    const slopeAngle = Math.atan2(yTop - yBottom, Math.abs(zTop - zBottom))
    const dirSign = zTop < zBottom ? 1 : -1
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.95, length)), matMarbleBright)
      rail.position.set(x + side * (width / 2 + 0.22), (yBottom + yTop) / 2 + 0.35, (zBottom + zTop) / 2)
      rail.rotation.x = dirSign * slopeAngle
      rail.castShadow = true
      proceduralRoot.add(rail)
    }

    // Central carved imperial dragon relief slab (丹陛御路)
    if (hasImperialSlab) {
      const slab = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.32, length + 0.2)), matImperialPath)
      slab.position.set(x, (yBottom + yTop) / 2 + 0.18, (zBottom + zTop) / 2)
      slab.rotation.x = dirSign * slopeAngle
      slab.receiveShadow = true
      proceduralRoot.add(slab)
    }
  }

  // ===== 1. Base Ground & Imperial Central Avenue =====
  const outerBackdrop = new THREE.Mesh(
    track(new THREE.PlaneGeometry(900, 900)),
    track(new THREE.MeshStandardMaterial({ color: 0x6f7a68, roughness: 0.96, metalness: 0.0 }))
  )
  outerBackdrop.rotation.x = -Math.PI / 2
  outerBackdrop.position.set(0, -0.18, -10)
  outerBackdrop.receiveShadow = true
  proceduralRoot.add(outerBackdrop)

  const groundMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(176, 232)), matGround)
  groundMesh.rotation.x = -Math.PI / 2
  groundMesh.position.set(0, 0, -13)
  groundMesh.receiveShadow = true
  proceduralRoot.add(groundMesh)

  // Raised central white-marble imperial road (御道)
  addBox(proceduralRoot, 7.6, 0.08, 178, 0, 0.04, 15, matImperialPath, false, true)

  // ===== 2. 午门 (Meridian Gate / Wufenglou, z = +72) =====
  const meridianGroup = new THREE.Group()
  proceduralRoot.add(meridianGroup)

  // Central massive crimson bastion split into piers leaving 3 walk-through arch tunnels
  // Center passage: x in [-3.4, 3.4], Side passages: x in [-13.5, -9.5] and [9.5, 13.5]
  const bastH = 8.8
  const bastD = 14
  addBox(meridianGroup, 6.1, bastH, bastD, -6.45, bastH / 2, 72, matCrimsonWall)
  addBox(meridianGroup, 6.1, bastH, bastD, 6.45, bastH / 2, 72, matCrimsonWall)
  addBox(meridianGroup, 22.5, bastH, bastD, -24.75, bastH / 2, 72, matCrimsonWall)
  addBox(meridianGroup, 22.5, bastH, bastD, 24.75, bastH / 2, 72, matCrimsonWall)
  // Upper masonry deck spanning above the 3 gate tunnels
  addBox(meridianGroup, 72, 2.8, bastD, 0, bastH - 1.4, 72, matCrimsonWall)
  // White marble parapet atop bastion
  addBox(meridianGroup, 72.4, 0.55, bastD + 0.4, 0, bastH + 0.25, 72, matMarbleBright)
  addPlaque(meridianGroup, '午门', 0, 7.3, 79.15, 3.8, 1.8)

  // Forward projecting East & West wings (雁翅楼底座)
  addBox(meridianGroup, 11, bastH, 26, -34.5, bastH / 2, 85, matCrimsonWall)
  addBox(meridianGroup, 11, bastH, 26, 34.5, bastH / 2, 85, matCrimsonWall)

  // Main upper Meridian Gate Hall (午门正楼)
  buildPalaceHall({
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
    colCountZ: 3
  })

  // Four Wufenglou square corner pavilions (东西四座重檐攒尖亭)
  const wingPavCoords: [number, number][] = [
    [-34.5, 72],
    [34.5, 72],
    [-34.5, 95],
    [34.5, 95]
  ]
  for (const [px, pz] of wingPavCoords) {
    buildPalaceHall({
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
  }
  // Connecting covered galleries along both wings (length along Z -> width=16 rotated 90 deg)
  for (const side of [-1, 1]) {
    addBox(meridianGroup, 6.2, 3.6, 15, side * 34.5, bastH + 2.2, 83.5, matCrimsonWall)
    const wingRoof = new THREE.Mesh(track(createHipRoofGeometry(16, 8.2, 13, 2.2)), matRoof)
    wingRoof.rotation.y = Math.PI / 2
    wingRoof.position.set(side * 34.5, bastH + 4.1, 83.5)
    meridianGroup.add(wingRoof)
  }

  // Meridian Gate Colliders (keep center & side passages open!)
  addCollider(-9.5, -3.5, 65, 79, 25, '午门中墩西')
  addCollider(3.5, 9.5, 65, 79, 25, '午门中墩东')
  addCollider(-40, -13.5, 65, 79, 25, '午门西城台')
  addCollider(13.5, 40, 65, 79, 25, '午门东城台')
  addCollider(-40.5, -28.5, 72, 99, 25, '午门西雁翅')
  addCollider(28.5, 40.5, 72, 99, 25, '午门东雁翅')

  // ===== 3. 内金水河与五座金水桥 (z = +44) =====
  // Water channel
  const riverMesh = new THREE.Mesh(track(new THREE.BoxGeometry(156, 0.35, 9.2)), matWater)
  riverMesh.position.set(0, -0.05, 44)
  riverMesh.receiveShadow = true
  proceduralRoot.add(riverMesh)

  // Marble river embankments & railings (leaving gaps at the 5 bridges)
  const bridgeXs = [-25, -13, 0, 13, 25]
  const bridgeWidths = [4.2, 4.6, 7.0, 4.6, 4.2]

  // Continuous low marble coping along riverbanks
  addBox(proceduralRoot, 156, 0.4, 0.8, 0, 0.2, 48.8, matMarbleBright)
  addBox(proceduralRoot, 156, 0.4, 0.8, 0, 0.2, 39.2, matMarbleBright)

  // River bank balustrades between bridges
  const riverGaps: Array<[number, number]> = [
    [-76, -27.3],
    [-22.7, -15.5],
    [-10.5, -3.8],
    [3.8, 10.5],
    [15.5, 22.7],
    [27.3, 76]
  ]
  for (const [gx1, gx2] of riverGaps) {
    addBalustradeRow(proceduralRoot, gx1, 48.8, gx2, 48.8, 0.2, 3.8)
    addBalustradeRow(proceduralRoot, gx1, 39.2, gx2, 39.2, 0.2, 3.8)
    // Prevent player walking into water outside bridges
    addCollider(gx1, gx2, 39.0, 49.0, 5, '内金水河')
  }

  // Five Arched White Marble Golden Water Bridges
  bridgeXs.forEach((bx, idx) => {
    const bw = bridgeWidths[idx]
    const segs = 12
    const span = 10.8
    for (let s = 0; s < segs; s++) {
      const t = (s + 0.5) / segs
      const bz = 49.4 - t * span
      const archH = Math.sin(t * Math.PI) * 1.35
      addBox(proceduralRoot, bw, 0.45 + archH * 0.25, span / segs + 0.14, bx, archH + 0.12, bz, matMarbleBright, true, true)
    }
    // Bridge arched side railings
    for (const side of [-1, 1]) {
      for (let s = 0; s <= 6; s++) {
        const t = s / 6
        const bz = 49.2 - t * 10.4
        const archH = Math.sin(t * Math.PI) * 1.35
        addBox(proceduralRoot, 0.34, 1.15, 0.34, bx + side * (bw / 2 - 0.15), archH + 0.65, bz, matMarbleBright)
      }
    }
  })

  // ===== 4. 太和门 (Gate of Supreme Harmony, z = +22) =====
  // Single-tier white marble terrace (y = 0 -> 1.8m)
  addBox(proceduralRoot, 48, 1.8, 16, 0, 0.9, 22, matMarble)
  addBalustradeRow(proceduralRoot, -24, 30, -6.5, 30, 1.8, 3.6)
  addBalustradeRow(proceduralRoot, 6.5, 30, 24, 30, 1.8, 3.6)
  addBalustradeRow(proceduralRoot, -24, 14, -6.5, 14, 1.8, 3.6)
  addBalustradeRow(proceduralRoot, 6.5, 14, 24, 14, 1.8, 3.6)
  // South & North staircases into Taihe Gate
  addStaircase(0, 33.8, 30.0, 0, 1.8, 12.2, true)
  addStaircase(0, 10.2, 14.0, 0, 1.8, 12.2, true)

  buildPalaceHall({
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
    openCenterPassage: true
  })

  // Flanking red walls + Zhaode / Zhendu side gates
  addBox(proceduralRoot, 28, 6.0, 2.2, -38, 3.0, 22, matCrimsonWall)
  addBox(proceduralRoot, 28, 6.0, 2.2, 38, 3.0, 22, matCrimsonWall)
  addBox(proceduralRoot, 28.4, 0.9, 3.2, -38, 6.3, 22, matRoof)
  addBox(proceduralRoot, 28.4, 0.9, 3.2, 38, 6.3, 22, matRoof)

  // Pair of Bronze Guardian Lions (太和门铜狮)
  for (const side of [-1, 1]) {
    addBox(proceduralRoot, 2.2, 1.6, 2.8, side * 11.5, 0.8, 32.5, matMarbleBright)
    addBox(proceduralRoot, 1.3, 1.8, 1.9, side * 11.5, 2.5, 32.5, matBronze)
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.65, 10, 8)), matBronze)
    head.position.set(side * 11.5, 3.65, 33.0)
    head.castShadow = true
    proceduralRoot.add(head)
    addCollider(side * 11.5 - 1.4, side * 11.5 + 1.4, 30.8, 34.2, 5, '太和门铜狮')
  }

  // Taihe Gate Colliders (keep central passage x in [-3.8, 3.8] open!)
  addCollider(-24, -4.0, 15.5, 28.5, 20, '太和门西侧')
  addCollider(4.0, 24, 15.5, 28.5, 20, '太和门东侧')
  addCollider(-55, -24, 20.5, 23.5, 10, '太和门西连墙')
  addCollider(24, 55, 20.5, 23.5, 10, '太和门东连墙')

  // ===== 5. 太和广场东西庑房 (Tiren Pavilion & Hongyi Pavilion, x = ±58) =====
  for (const side of [-1, 1]) {
    const wx = side * 58
    // Long covered side galleries (length along Z -> width=89 rotated 90 deg)
    addBox(proceduralRoot, 9.5, 5.2, 86, wx, 2.6, -24, matCrimsonWall)
    const galleryRoof = new THREE.Mesh(track(createHipRoofGeometry(89, 12.2, 80, 3.2)), matRoof)
    galleryRoof.rotation.y = Math.PI / 2
    galleryRoof.position.set(wx, 5.3, -24)
    galleryRoof.castShadow = true
    proceduralRoot.add(galleryRoof)

    // Central pavilion accent (体仁阁 / 弘义阁)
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

    // Gilded bronze fire-water vats (鎏金铜缸) along gallery front
    for (let gz = -48; gz <= 4; gz += 13) {
      const vat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.58, 1.15, 12)), matGold)
      vat.position.set(wx - side * 7.2, 0.65, gz)
      vat.castShadow = true
      proceduralRoot.add(vat)
    }

    addCollider(wx - 7.5, wx + 7.5, -69, 21, 18, side > 0 ? '体仁阁东庑' : '弘义阁西庑')
  }

  // ===== 6. 工字形三层汉白玉须弥座台基 (Three-Tier Grand Marble Terrace, y = 0 -> 5.4m) =====
  // Supporting 太和殿 (z=-46), 中和殿 (z=-74), 保和殿 (z=-98)
  const addThreeTierBlock = (x: number, z: number, topW: number, topD: number) => {
    // Tier 1 (0 -> 1.8m)
    addBox(proceduralRoot, topW + 8, 1.8, topD + 8, x, 0.9, z, matMarble)
    // Tier 2 (1.8 -> 3.6m)
    addBox(proceduralRoot, topW + 4, 1.8, topD + 4, x, 2.7, z, matMarble)
    // Tier 3 (3.6 -> 5.4m)
    addBox(proceduralRoot, topW, 1.8, topD, x, 4.5, z, matMarbleBright)
  }

  // Southern wide terrace for Taihe Hall & front Danbi moon platform (z = -31 to -59)
  addThreeTierBlock(0, -45, 54, 28)
  // Narrower middle terrace waist for Zhonghe Hall (z = -59 to -85)
  addThreeTierBlock(0, -72, 32, 28)
  // Northern wide terrace for Baohe Hall (z = -85 to -109)
  addThreeTierBlock(0, -97, 46, 24)

  // Perimeter white marble balustrades on Top Tier (y = 5.4m)
  // Front south edge of Taihe terrace (z = -31), leaving central stair opening [-11, 11]
  addBalustradeRow(proceduralRoot, -27, -31.1, -11.2, -31.1, 5.4, 3.4)
  addBalustradeRow(proceduralRoot, 11.2, -31.1, 27, -31.1, 5.4, 3.4)
  // East & West edges of Taihe terrace
  addBalustradeRow(proceduralRoot, -26.8, -31.1, -26.8, -58.8, 5.4, 3.6)
  addBalustradeRow(proceduralRoot, 26.8, -31.1, 26.8, -58.8, 5.4, 3.6)
  // Middle waist edges
  addBalustradeRow(proceduralRoot, -15.8, -58.8, -15.8, -85.0, 5.4, 3.6)
  addBalustradeRow(proceduralRoot, 15.8, -58.8, 15.8, -85.0, 5.4, 3.6)
  // North Baohe terrace edges (leaving north stair opening [-8, 8])
  addBalustradeRow(proceduralRoot, -22.8, -85.0, -22.8, -108.8, 5.4, 3.6)
  addBalustradeRow(proceduralRoot, 22.8, -85.0, 22.8, -108.8, 5.4, 3.6)
  addBalustradeRow(proceduralRoot, -22.8, -108.8, -8.2, -108.8, 5.4, 3.4)
  addBalustradeRow(proceduralRoot, 8.2, -108.8, 22.8, -108.8, 5.4, 3.4)

  // Lower tier outer balustrades (Tier 1 & Tier 2 southern facade for visual richness)
  addBalustradeRow(proceduralRoot, -31, -27.2, -11.5, -27.2, 1.8, 3.8)
  addBalustradeRow(proceduralRoot, 11.5, -27.2, 31, -27.2, 1.8, 3.8)
  addBalustradeRow(proceduralRoot, -29, -29.2, -11.5, -29.2, 3.6, 3.8)
  addBalustradeRow(proceduralRoot, 11.5, -29.2, 29, -29.2, 3.6, 3.8)

  // Grand Southern Triple Marble Staircase up to Taihe Hall (z = -21 -> -31, y = 0 -> 5.4m)
  addStaircase(0, -21.0, -31.0, 0, 5.4, 21.6, true)
  // Northern Staircase descending behind Baohe Hall (z = -117.5 -> -109.0, y = 0 -> 5.4m)
  addStaircase(0, -117.5, -109.0, 0, 5.4, 15.6, true)

  // ===== 7. 太和殿 (Hall of Supreme Harmony, z = -46, y = 5.4m) =====
  buildPalaceHall({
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
    colCountZ: 5
  })
  addCollider(-22.2, 22.2, -56.6, -35.4, 30, '太和殿')

  // Ceremonial terrace artifacts on Taihe moon terrace (y = 5.4m, z = -33)
  // 日晷 (Sundial, east)
  addBox(proceduralRoot, 1.8, 1.2, 1.8, 14.5, 6.0, -33.0, matMarbleBright)
  const sundialDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 18)), matMarbleBright)
  sundialDisc.position.set(14.5, 7.1, -33.0)
  sundialDisc.rotation.x = Math.PI / 4
  proceduralRoot.add(sundialDisc)
  // 嘉量 (Standard Grain Measure, west)
  addBox(proceduralRoot, 2.0, 1.2, 2.0, -14.5, 6.0, -33.0, matMarbleBright)
  addBox(proceduralRoot, 1.35, 1.6, 1.35, -14.5, 7.4, -33.0, matGold)
  // 铜鹤 & 铜龟 (Bronze Crane & Tortoise)
  for (const side of [-1, 1]) {
    addBox(proceduralRoot, 1.5, 1.0, 1.5, side * 9.5, 5.9, -32.8, matMarbleBright)
    const statue = new THREE.Mesh(track(new THREE.CylinderGeometry(0.25, 0.48, 1.8, 10)), matBronze)
    statue.position.set(side * 9.5, 7.3, -32.8)
    statue.castShadow = true
    proceduralRoot.add(statue)
  }
  // 鎏金香炉 (Incense burners)
  for (const bx of [-18, -6, 6, 18]) {
    const censer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.42, 1.2, 10)), matBronze)
    censer.position.set(bx, 6.0, -31.8)
    proceduralRoot.add(censer)
  }

  // ===== 8. 中和殿 (Hall of Central Harmony, z = -74, y = 5.4m) =====
  buildPalaceHall({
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
    colCountZ: 5
  })
  addCollider(-8.2, 8.2, -82.2, -65.8, 25, '中和殿')

  // ===== 9. 保和殿 (Hall of Preserving Harmony, z = -98, y = 5.4m) =====
  buildPalaceHall({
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
    colCountZ: 4
  })
  addCollider(-17.2, 17.2, -106.4, -89.6, 28, '保和殿')

  // ===== 10. Outer Imperial Enclosure Walls & Four Corner Watchtowers (宫墙与角楼) =====
  const wallH = 8.4
  const wallT = 3.2
  // West wall (x = -84), East wall (x = +84), North wall (z = -124), South outer walls flanking Meridian Gate
  addBox(proceduralRoot, wallT, wallH, 226, -84, wallH / 2, -13, matCrimsonWall)
  addBox(proceduralRoot, wallT, wallH, 226, 84, wallH / 2, -13, matCrimsonWall)
  addBox(proceduralRoot, 171, wallH, wallT, 0, wallH / 2, -125, matCrimsonWall)
  addBox(proceduralRoot, 46, wallH, wallT, -62, wallH / 2, 98, matCrimsonWall)
  addBox(proceduralRoot, 46, wallH, wallT, 62, wallH / 2, 98, matCrimsonWall)

  // Golden glazed tile coping on top of all enclosure walls
  addBox(proceduralRoot, wallT + 0.8, 1.1, 226.4, -84, wallH + 0.55, -13, matRoof, false)
  addBox(proceduralRoot, wallT + 0.8, 1.1, 226.4, 84, wallH + 0.55, -13, matRoof, false)
  addBox(proceduralRoot, 171.6, 1.1, wallT + 0.8, 0, wallH + 0.55, -125, matRoof, false)
  addBox(proceduralRoot, 46.6, 1.1, wallT + 0.8, -62, wallH + 0.55, 98, matRoof, false)
  addBox(proceduralRoot, 46.6, 1.1, wallT + 0.8, 62, wallH + 0.55, 98, matRoof, false)

  // Four ornate Corner Watchtowers (紫禁城角楼)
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

  // Ancient Imperial Cypress silhouettes flanking outer forecourt & northern garden backdrop
  const cypressCoords: [number, number, number][] = [
    [-68, 62, 1.1], [-72, 50, 1.0], [-66, 36, 1.2],
    [68, 62, 1.05], [72, 50, 1.15], [66, 36, 0.95],
    [-46, -114, 1.2], [-34, -118, 1.05], [34, -118, 1.1], [46, -114, 1.25],
    [-58, -96, 1.15], [58, -96, 1.1]
  ]
  const trunkGeom = track(new THREE.CylinderGeometry(0.45, 0.62, 3.6, 7))
  const crownLowGeom = track(new THREE.ConeGeometry(3.2, 5.5, 8))
  const crownTopGeom = track(new THREE.ConeGeometry(2.2, 4.4, 8))
  for (const [tx, tz, sc] of cypressCoords) {
    const tree = new THREE.Group()
    tree.position.set(tx, 0, tz)
    tree.scale.setScalar(sc)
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

  // Subtle decorative palace lanterns glowing at dusk along the central imperial road
  const lanternGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffd57e,
      emissive: new THREE.Color(0xff9933),
      emissiveIntensity: 0.25,
      roughness: 0.3
    })
  )
  for (const lz of [60, 34, 6, -14]) {
    for (const side of [-1, 1]) {
      addBox(proceduralRoot, 0.24, 3.2, 0.24, side * 6.2, 1.6, lz, matDarkTrim, false)
      const lamp = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.78, 0.62)), lanternGlowMat)
      lamp.position.set(side * 6.2, 3.35, lz)
      proceduralRoot.add(lamp)
    }
  }

  // ===== 11. Interactive 3D Landmark Hotspots =====
  const hotspots: HotspotRuntime[] = []
  const markerOuterGeom = track(new THREE.OctahedronGeometry(0.85, 0))
  const markerRingGeom = track(new THREE.TorusGeometry(1.35, 0.08, 8, 24))
  const markerBeamGeom = track(new THREE.CylinderGeometry(0.06, 0.14, 3.2, 8))
  const markerHitGeom = track(new THREE.SphereGeometry(2.1, 10, 8))

  const markerCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffd76a,
      emissive: new THREE.Color(0xd96b27),
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.6
    })
  )
  const markerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfce08b,
      transparent: true,
      opacity: 0.78
    })
  )
  const markerBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf5b942,
      transparent: true,
      opacity: 0.28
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
    beam.position.y = -2.2
    group.add(beam)

    const hitMesh = new THREE.Mesh(markerHitGeom, markerHitMat)
    hitMesh.userData = { hotspotId: h.id }
    group.add(hitMesh)

    scene.add(group)
    hotspots.push({ data: h, hitMesh, group, baseY: h.markerY })
  }

  // ===== 12. Continuous Elevation Function (Bridges + Terraces + Grand Staircases) =====
  const getGroundHeight = (x: number, z: number): number => {
    // 1. Five arched Golden Water Bridges (z in [38.6, 49.4])
    if (z >= 38.6 && z <= 49.4) {
      for (let i = 0; i < bridgeXs.length; i++) {
        const halfW = bridgeWidths[i] / 2 + 0.2
        if (Math.abs(x - bridgeXs[i]) <= halfW) {
          const t = (49.4 - z) / 10.8
          return Math.max(0, Math.sin(t * Math.PI) * 1.35) + 0.32
        }
      }
    }

    // 2. Taihe Gate terrace & stairs (z in [10.2, 33.8], x in [-24, 24])
    if (Math.abs(x) <= 24) {
      if (z >= 14.0 && z <= 30.0) {
        return 1.8
      }
      if (Math.abs(x) <= 6.2) {
        if (z > 30.0 && z <= 33.8) {
          return 1.8 * (1 - (z - 30.0) / 3.8)
        }
        if (z >= 10.2 && z < 14.0) {
          return 1.8 * ((z - 10.2) / 3.8)
        }
      }
    }

    // 3. Southern Grand Staircase up to Taihe Hall terrace (z in [-31, -21], x in [-11, 11])
    if (Math.abs(x) <= 11.0 && z <= -21.0 && z >= -31.0) {
      const t = (-21.0 - z) / 10.0
      return Math.min(5.4, Math.max(0, t * 5.4))
    }

    // 4. Northern Staircase behind Baohe Hall (z in [-117.5, -109], x in [-8, 8])
    if (Math.abs(x) <= 8.0 && z >= -117.5 && z <= -109.0) {
      const t = (z - -117.5) / 8.5
      return Math.min(5.4, Math.max(0, t * 5.4))
    }

    // 5. Three-tier I-shaped Marble Terrace top decks (y = 5.4m)
    const onTaiheDeck = z <= -31.0 && z >= -59.0 && Math.abs(x) <= 27.0
    const onZhongheDeck = z <= -59.0 && z >= -85.0 && Math.abs(x) <= 16.0
    const onBaoheDeck = z <= -85.0 && z >= -109.0 && Math.abs(x) <= 23.0
    if (onTaiheDeck || onZhongheDeck || onBaoheDeck) {
      return 5.4
    }

    return 0
  }

  // Prevent stepping straight off/into the steep marble terrace walls outside stair openings
  // Front wall of Taihe terrace (z ~ -29.5) left & right of central staircase
  addCollider(-31, -11.3, -31.2, -26.8, 4.8, '太和殿台基南西侧')
  addCollider(11.3, 31, -31.2, -26.8, 4.8, '太和殿台基南东侧')
  // Side walls of Taihe terrace
  addCollider(-31.5, -27.2, -59.5, -27.0, 4.8, '太和殿台基西侧')
  addCollider(27.2, 31.5, -59.5, -27.0, 4.8, '太和殿台基东侧')
  // North wall of Baohe terrace outside north stairs
  addCollider(-27, -8.3, -112.5, -108.8, 4.8, '保和殿台基北西侧')
  addCollider(8.3, 27, -112.5, -108.8, 4.8, '保和殿台基北东侧')

  // ===== 13. Named Spatial Zones for HUD Location Indicator =====
  const zones: ZoneLabel[] = [
    { id: 'meridian-south', name: '午门广场', minX: -50, maxX: 50, minZ: 79, maxZ: 105 },
    { id: 'meridian-gate', name: '午门城洞', minX: -40, maxX: 40, minZ: 64, maxZ: 79 },
    { id: 'golden-water', name: '内金水桥广场', minX: -70, maxX: 70, minZ: 34, maxZ: 64 },
    { id: 'taihe-gate', name: '太和门', minX: -35, maxX: 35, minZ: 12, maxZ: 34 },
    { id: 'taihe-square', name: '太和广场', minX: -60, maxX: 60, minZ: -21, maxZ: 12 },
    { id: 'taihe-stairs', name: '太和殿丹陛御路', minX: -14, maxX: 14, minZ: -31, maxZ: -21 },
    { id: 'taihe-hall', name: '太和殿三层汉白玉月台', minX: -30, maxX: 30, minZ: -61, maxZ: -31 },
    { id: 'zhonghe-hall', name: '中和殿台基', minX: -20, maxX: 20, minZ: -86, maxZ: -61 },
    { id: 'baohe-hall', name: '保和殿台基', minX: -26, maxX: 26, minZ: -112, maxZ: -86 }
  ]

  const getZoneName = (x: number, z: number): string => {
    for (const zone of zones) {
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
        return zone.name
      }
    }
    return '紫禁城外朝宫院'
  }

  // ===== 14. Panoramic Camera Presets =====
  const presets: CameraPreset[] = [
    {
      id: 'aerial-overview',
      label: '鸟瞰全局',
      position: { x: 96, y: 74, z: 88 },
      target: { x: 0, y: 8, z: -20 }
    },
    {
      id: 'taihe-hero',
      label: '太和殿正面',
      position: { x: 26, y: 24, z: 2 },
      target: { x: 0, y: 12, z: -46 }
    },
    {
      id: 'meridian-lookback',
      label: '午门回望',
      position: { x: -34, y: 28, z: 12 },
      target: { x: 0, y: 8, z: 68 }
    },
    {
      id: 'axis-symmetry',
      label: '中轴俯瞰',
      position: { x: 0, y: 92, z: 112 },
      target: { x: 0, y: 6, z: -38 }
    }
  ]

  // ===== 15. Lighting Presets (清晨 / 正午 / 黄昏) =====
  const applyLighting = (preset: LightingPreset) => {
    const nextSky = track(createSkyDomeTexture(preset))
    skyMat.map = nextSky
    skyMat.needsUpdate = true
    skyTex = nextSky

    if (preset === 'morning') {
      sunLight.position.set(110, 48, 65)
      sunLight.color.setHex(0xffdfa8)
      sunLight.intensity = 2.05
      hemiLight.color.setHex(0xc8dcf5)
      hemiLight.groundColor.setHex(0x8c735b)
      hemiLight.intensity = 0.82
      fillLight.intensity = 0.45
      scene.fog = new THREE.FogExp2(0xe6d9c8, 0.0028)
      lanternGlowMat.emissiveIntensity = 0.45
      matDoors.emissive.setHex(0x281406)
      matDoors.emissiveIntensity = 0.2
    } else if (preset === 'sunset') {
      sunLight.position.set(-125, 28, 35)
      sunLight.color.setHex(0xff8e47)
      sunLight.intensity = 2.35
      hemiLight.color.setHex(0xd99b88)
      hemiLight.groundColor.setHex(0x4b332f)
      hemiLight.intensity = 0.65
      fillLight.color.setHex(0x7c74b0)
      fillLight.intensity = 0.35
      scene.fog = new THREE.FogExp2(0xb8735c, 0.0032)
      lanternGlowMat.emissiveIntensity = 1.65
      matDoors.emissive.setHex(0x6e3a10)
      matDoors.emissiveIntensity = 0.52
    } else {
      // noon
      sunLight.position.set(85, 118, 70)
      sunLight.color.setHex(0xfff7e6)
      sunLight.intensity = 2.3
      hemiLight.color.setHex(0xd2e7ff)
      hemiLight.groundColor.setHex(0x968570)
      hemiLight.intensity = 0.92
      fillLight.color.setHex(0xb8d4ff)
      fillLight.intensity = 0.5
      scene.fog = new THREE.FogExp2(0xdce6ee, 0.0019)
      lanternGlowMat.emissiveIntensity = 0.15
      matDoors.emissive.setHex(0x000000)
      matDoors.emissiveIntensity = 0
    }
  }

  // ===== 16. Optional External GLB/GLTF Model Slot =====
  const loadCustomGlb = async (url: string): Promise<boolean> => {
    if (!url || !url.trim()) return false
    const loader = new GLTFLoader()
    try {
      const gltf = await loader.loadAsync(url.trim())
      // Clear any previously mounted GLB
      while (customModelContainer.children.length > 0) {
        customModelContainer.remove(customModelContainer.children[0])
      }
      const root = gltf.scene
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const maxDim = Math.max(size.x, size.y, size.z, 1)
      const scale = 140 / maxDim
      root.scale.setScalar(scale)
      box.setFromObject(root)
      const center = box.getCenter(new THREE.Vector3())
      root.position.set(-center.x, -box.min.y, -center.z - 20)
      customModelContainer.add(root)
      proceduralRoot.visible = false
      return true
    } catch (err) {
      console.warn('[VirtualTour] Failed to load custom GLB, keeping procedural Forbidden City:', err)
      proceduralRoot.visible = true
      return false
    }
  }

  // ===== 17. Per-frame Ambient Animations =====
  const update = (_delta: number, elapsed: number) => {
    // Gentle bobbing & rotation on interactive hotspot gems
    for (let i = 0; i < hotspots.length; i++) {
      const h = hotspots[i]
      h.group.position.y = h.baseY + Math.sin(elapsed * 2.1 + i * 0.9) * 0.42
      h.group.children[0].rotation.y = elapsed * 1.1 + i
    }
    // Subtle shimmer on Inner Golden Water River
    matWater.roughness = 0.12 + Math.sin(elapsed * 1.4) * 0.04
  }

  const dispose = () => {
    for (const d of disposables) {
      d.dispose()
    }
    void skyTex
  }

  return {
    scene,
    worldBounds: { minX: -78, maxX: 78, minZ: -120, maxZ: 96 },
    // Spawn on the imperial road inside Taihe Square facing the majestic Hall of Supreme Harmony
    spawnPoint: { x: 0, z: 6, yaw: 0, pitch: 0.06 },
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
