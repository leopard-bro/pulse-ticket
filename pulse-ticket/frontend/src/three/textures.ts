import * as THREE from 'three'
import type { LightingPreset } from './types'

export interface PbrTextureSet {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

/**
 * Deterministic hash for repeatable procedural micro-detail across reloads.
 */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

/**
 * Converts a grayscale heightfield canvas into an OpenGL tangent-space Normal Map
 * using a seamless wrapping Sobel operator.
 */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width
  const h = heightCanvas.height
  const srcCtx = heightCanvas.getContext('2d')!
  const src = srcCtx.getImageData(0, 0, w, h).data

  const [outCanvas, outCtx] = makeCanvas(w, h)
  const out = outCtx.createImageData(w, h)
  const dst = out.data

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w
    const wy = ((y % h) + h) % h
    return src[(wy * w + wx) * 4] / 255
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1)
      const t = sample(x, y - 1)
      const tr = sample(x + 1, y - 1)
      const l = sample(x - 1, y)
      const r = sample(x + 1, y)
      const bl = sample(x - 1, y + 1)
      const b = sample(x, y + 1)
      const br = sample(x + 1, y + 1)

      const dX = tr + 2 * r + br - (tl + 2 * l + bl)
      const dY = bl + 2 * b + br - (tl + 2 * t + tr)

      let nx = -dX * strength
      let ny = dY * strength
      let nz = 1.0
      const invLen = 1 / Math.hypot(nx, ny, nz)
      nx *= invLen
      ny *= invLen
      nz *= invLen

      const idx = (y * w + x) * 4
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255)
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      dst[idx + 3] = 255
    }
  }

  outCtx.putImageData(out, 0, 0)
  return outCanvas
}

function buildPbrSet(
  albedoCanvas: HTMLCanvasElement,
  heightCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  normalStrength = 2.6
): PbrTextureSet {
  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, normalStrength)
  const map = configureTexture(albedoCanvas, repeatX, repeatY, true)
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false)
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false)
  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose()
      normalMap.dispose()
      roughnessMap.dispose()
    }
  }
}

/**
 * 1. Imperial Yellow Glazed Roof Tiles PBR (故宫黄色琉璃筒瓦 — 高反光釉面 + 真实瓦垄法线).
 */
export function createGlazedTilePbr(repeatX = 1, repeatY = 1): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const cols = 10
  const colW = S / cols
  const rows = 10
  const rowH = S / rows

  for (let i = 0; i < cols; i++) {
    const x = i * colW
    // Albedo cylindrical glazed yellow gradient
    const aGrad = aCtx.createLinearGradient(x, 0, x + colW, 0)
    aGrad.addColorStop(0.0, '#784A07')
    aGrad.addColorStop(0.16, '#B87B12')
    aGrad.addColorStop(0.42, '#EAA827')
    aGrad.addColorStop(0.54, '#F9D262')
    aGrad.addColorStop(0.76, '#CA8815')
    aGrad.addColorStop(1.0, '#6B4006')
    aCtx.fillStyle = aGrad
    aCtx.fillRect(x, 0, colW + 1, S)

    // Heightfield: semi-cylindrical ridge (bright peak in center, dark trough at joints)
    const hGrad = hCtx.createLinearGradient(x, 0, x + colW, 0)
    hGrad.addColorStop(0.0, '#1C1C1C')
    hGrad.addColorStop(0.2, '#888888')
    hGrad.addColorStop(0.5, '#F5F5F5')
    hGrad.addColorStop(0.8, '#888888')
    hGrad.addColorStop(1.0, '#1C1C1C')
    hCtx.fillStyle = hGrad
    hCtx.fillRect(x, 0, colW + 1, S)

    // Roughness: glossy ceramic glaze (low gray ~0.2) on crown, dusty matte (~0.58) in grooves
    const rGrad = rCtx.createLinearGradient(x, 0, x + colW, 0)
    rGrad.addColorStop(0.0, '#9A9A9A')
    rGrad.addColorStop(0.24, '#444444')
    rGrad.addColorStop(0.5, '#2E2E2E')
    rGrad.addColorStop(0.76, '#444444')
    rGrad.addColorStop(1.0, '#9A9A9A')
    rCtx.fillStyle = rGrad
    rCtx.fillRect(x, 0, colW + 1, S)
  }

  // Horizontal overlapping tile lips (瓦片叠压接缝)
  for (let r = 0; r < rows; r++) {
    const y = r * rowH
    aCtx.fillStyle = 'rgba(58, 30, 4, 0.42)'
    aCtx.fillRect(0, y, S, 4)
    aCtx.fillStyle = 'rgba(255, 244, 196, 0.25)'
    aCtx.fillRect(0, y + 4, S, 3)

    hCtx.fillStyle = 'rgba(0, 0, 0, 0.55)'
    hCtx.fillRect(0, y, S, 5)
    hCtx.fillStyle = 'rgba(255, 255, 255, 0.2)'
    hCtx.fillRect(0, y + 5, S, 4)

    rCtx.fillStyle = 'rgba(180, 180, 180, 0.45)'
    rCtx.fillRect(0, y, S, 5)
  }

  // Subtle ceramic glaze speckle variation
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 1) * S
    const y = hash2(i, 2) * S
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 238, 175, 0.06)' : 'rgba(80, 40, 5, 0.06)'
    aCtx.fillRect(x, y, 4, 4)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 3.6)
}

/**
 * 2. Forbidden City Weathered Vermilion Palace Wall PBR (故宫朱红宫墙 — 抹灰肌理与砖缝法线).
 */
export function createPalaceWallPbr(repeatX = 4, repeatY = 2): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const grad = aCtx.createLinearGradient(0, 0, 0, S)
  grad.addColorStop(0.0, '#A52F26')
  grad.addColorStop(0.55, '#91251E')
  grad.addColorStop(0.88, '#7A1E18')
  grad.addColorStop(1.0, '#621914')
  aCtx.fillStyle = grad
  aCtx.fillRect(0, 0, S, S)

  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, S, S)

  rCtx.fillStyle = '#C8C8C8'
  rCtx.fillRect(0, 0, S, S)

  // Subtle lime plaster patches & mineral grain
  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, 3) * S
    const y = hash2(i, 7) * S
    const w = 2 + hash2(i, 11) * 10
    const h = 2 + hash2(i, 13) * 6
    const dark = i % 2 === 0
    aCtx.fillStyle = dark ? 'rgba(42, 8, 5, 0.06)' : 'rgba(245, 198, 178, 0.045)'
    aCtx.fillRect(x, y, w, h)
    hCtx.fillStyle = dark ? 'rgba(90, 90, 90, 0.25)' : 'rgba(175, 175, 175, 0.25)'
    hCtx.fillRect(x, y, w, h)
    rCtx.fillStyle = dark ? 'rgba(220, 220, 220, 0.16)' : 'rgba(170, 170, 170, 0.14)'
    rCtx.fillRect(x, y, w, h)
  }

  // Faint underlying masonry course lines
  const rows = 12
  const rh = S / rows
  for (let r = 0; r < rows; r++) {
    const y = r * rh
    aCtx.fillStyle = 'rgba(58, 12, 8, 0.11)'
    aCtx.fillRect(0, y, S, 2)
    hCtx.fillStyle = 'rgba(55, 55, 55, 0.45)'
    hCtx.fillRect(0, y, S, 2)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 1.8)
}

/**
 * 3. Courtyard Imperial Stone Flagstones PBR (太和广场灰砖御地 — 砖缝凹槽法线 + 踩踏抛光差异).
 */
export function createCourtyardBrickPbr(repeatX = 42, repeatY = 56): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  aCtx.fillStyle = '#9D9587'
  aCtx.fillRect(0, 0, S, S)
  hCtx.fillStyle = '#303030'
  hCtx.fillRect(0, 0, S, S)
  rCtx.fillStyle = '#EAEAEA'
  rCtx.fillRect(0, 0, S, S)

  const rows = 8
  const cols = 4
  const h = S / rows
  const w = S / cols
  const tones = ['#C5BDB0', '#B8B0A0', '#CEC7B8', '#AFA799', '#BFB7A8', '#B3ABA0']

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (w / 2)
    for (let c = -1; c <= cols; c++) {
      const bx = c * w + offset
      const by = r * h
      const idx = Math.abs(r * 7 + c * 3 + 17)
      aCtx.fillStyle = tones[idx % tones.length]
      aCtx.fillRect(bx + 2.5, by + 2.5, w - 5, h - 5)

      // Elevated stone slab in height map with beveled edge
      const slabH = 175 + (idx % 5) * 12
      hCtx.fillStyle = `rgb(${slabH},${slabH},${slabH})`
      hCtx.fillRect(bx + 3, by + 3, w - 6, h - 6)

      // Worn semi-smooth stone face roughness (~0.68 - 0.84)
      const rVal = 170 + (idx % 4) * 14
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`
      rCtx.fillRect(bx + 3, by + 3, w - 6, h - 6)
    }
  }

  // Fine mineral pitting across paving slabs
  for (let i = 0; i < 3600; i++) {
    const x = hash2(i, 19) * S
    const y = hash2(i, 23) * S
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(45,40,35,0.08)'
    aCtx.fillRect(x, y, 3, 2)
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.16)' : 'rgba(80,80,80,0.2)'
    hCtx.fillRect(x, y, 2, 2)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 2.8)
}

/**
 * 4. White Hanbaiyu Marble PBR (汉白玉须弥座与栏板 — 天然云纹 + 精雕石块接缝 + 温润石光).
 */
export function createMarblePbr(repeatX = 6, repeatY = 2): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const grad = aCtx.createLinearGradient(0, 0, S, S)
  grad.addColorStop(0.0, '#F5F0E6')
  grad.addColorStop(0.5, '#EAE1D2')
  grad.addColorStop(1.0, '#F3ECE0')
  aCtx.fillStyle = grad
  aCtx.fillRect(0, 0, S, S)

  hCtx.fillStyle = '#D4D4D4'
  hCtx.fillRect(0, 0, S, S)

  rCtx.fillStyle = '#7C7C7C'
  rCtx.fillRect(0, 0, S, S)

  // Organic layered marble veins
  for (let i = 0; i < 18; i++) {
    const y0 = (i * 31) % S
    aCtx.strokeStyle = i % 3 === 0 ? 'rgba(155, 145, 132, 0.22)' : 'rgba(195, 186, 172, 0.18)'
    aCtx.lineWidth = 1.2 + (i % 3) * 0.8
    aCtx.beginPath()
    aCtx.moveTo(0, y0)
    aCtx.bezierCurveTo(S * 0.3, y0 - 18 + (i % 5) * 7, S * 0.7, y0 + 22 - (i % 4) * 8, S, y0 + 4)
    aCtx.stroke()

    rCtx.strokeStyle = 'rgba(150, 150, 150, 0.28)'
    rCtx.lineWidth = 2
    rCtx.beginPath()
    rCtx.moveTo(0, y0)
    rCtx.bezierCurveTo(S * 0.3, y0 - 18 + (i % 5) * 7, S * 0.7, y0 + 22 - (i % 4) * 8, S, y0 + 4)
    rCtx.stroke()
  }

  // Carved ashlar stone block joints & subtle relief border
  const drawJoint = (x: number, y: number, w: number, h: number) => {
    aCtx.strokeStyle = 'rgba(128, 118, 104, 0.3)'
    aCtx.lineWidth = 2
    aCtx.strokeRect(x, y, w, h)

    hCtx.strokeStyle = '#383838'
    hCtx.lineWidth = 4
    hCtx.strokeRect(x, y, w, h)

    // Subtle carved inner molding frame
    hCtx.strokeStyle = '#EFEFEF'
    hCtx.lineWidth = 3
    hCtx.strokeRect(x + 12, y + 12, w - 24, h - 24)

    rCtx.strokeStyle = '#CCCCCC'
    rCtx.lineWidth = 4
    rCtx.strokeRect(x, y, w, h)
  }
  drawJoint(4, 4, 248, 246)
  drawJoint(260, 4, 248, 246)
  drawJoint(4, 260, 248, 246)
  drawJoint(260, 260, 248, 246)

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 2.2)
}

/**
 * 5. Qing Imperial Hexi Architectural Painting & Dougong Bracket Band PBR (青绿金龙和玺彩画斗拱).
 */
export function createHexiPaintingPbr(repeatX = 8, repeatY = 1): PbrTextureSet {
  const S = 512
  const H = 128
  const [albedo, aCtx] = makeCanvas(S, H)
  const [height, hCtx] = makeCanvas(S, H)
  const [rough, rCtx] = makeCanvas(S, H)

  // Deep lapis blue upper beam + malachite green lower dougong zone
  aCtx.fillStyle = '#163656'
  aCtx.fillRect(0, 0, S, 70)
  aCtx.fillStyle = '#185A47'
  aCtx.fillRect(0, 70, S, 58)

  hCtx.fillStyle = '#707070'
  hCtx.fillRect(0, 0, S, H)
  rCtx.fillStyle = '#9C9C9C'
  rCtx.fillRect(0, 0, S, H)

  // Raised gilded horizontal moldings
  const goldBands = [0, 66, 120]
  for (const gy of goldBands) {
    aCtx.fillStyle = '#E8BC52'
    aCtx.fillRect(0, gy, S, 8)
    hCtx.fillStyle = '#E5E5E5'
    hCtx.fillRect(0, gy, S, 8)
    rCtx.fillStyle = '#383838'
    rCtx.fillRect(0, gy, S, 8)
  }

  // Repeating ornamental gilded dragon-lotus cartouches & protruding 3D dougong brackets
  for (let x = 20; x < S; x += 64) {
    aCtx.strokeStyle = '#F5CF6A'
    aCtx.lineWidth = 3
    aCtx.strokeRect(x - 12, 14, 48, 44)
    hCtx.strokeStyle = '#DCDCDC'
    hCtx.lineWidth = 4
    hCtx.strokeRect(x - 12, 14, 48, 44)
    rCtx.strokeStyle = '#404040'
    rCtx.lineWidth = 4
    rCtx.strokeRect(x - 12, 14, 48, 44)

    aCtx.fillStyle = '#CF3D2E'
    aCtx.beginPath()
    aCtx.arc(x + 12, 36, 12, 0, Math.PI * 2)
    aCtx.fill()
    aCtx.strokeStyle = '#FCE18B'
    aCtx.lineWidth = 2.5
    aCtx.beginPath()
    aCtx.arc(x + 12, 36, 16, 0, Math.PI * 2)
    aCtx.stroke()
    hCtx.fillStyle = '#F2F2F2'
    hCtx.beginPath()
    hCtx.arc(x + 12, 36, 14, 0, Math.PI * 2)
    hCtx.fill()

    // Carved 3D dougong bracket blocks (斗拱节奏)
    aCtx.fillStyle = '#DCA938'
    aCtx.fillRect(x - 10, 80, 16, 32)
    aCtx.fillRect(x + 18, 80, 16, 32)
    aCtx.fillStyle = '#A62D24'
    aCtx.fillRect(x + 6, 84, 12, 28)

    hCtx.fillStyle = '#FAFAFA'
    hCtx.fillRect(x - 10, 80, 16, 32)
    hCtx.fillRect(x + 18, 80, 16, 32)
    hCtx.fillStyle = '#B8B8B8'
    hCtx.fillRect(x + 6, 84, 12, 28)

    rCtx.fillStyle = '#4A4A4A'
    rCtx.fillRect(x - 10, 80, 16, 32)
    rCtx.fillRect(x + 18, 80, 16, 32)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 3.0)
}

/**
 * 6. Traditional Imperial Palace Lattice Doors PBR (朱漆菱花隔扇门).
 */
export function createDoorLatticePbr(repeatX = 6, repeatY = 1): PbrTextureSet {
  const W = 256
  const H = 512
  const [albedo, aCtx] = makeCanvas(W, H)
  const [height, hCtx] = makeCanvas(W, H)
  const [rough, rCtx] = makeCanvas(W, H)

  aCtx.fillStyle = '#7E1E19'
  aCtx.fillRect(0, 0, W, H)
  hCtx.fillStyle = '#C8C8C8'
  hCtx.fillRect(0, 0, W, H)
  rCtx.fillStyle = '#6C6C6C'
  rCtx.fillRect(0, 0, W, H)

  // Recessed warm Xuan-paper lattice pane
  aCtx.fillStyle = '#DFC08A'
  aCtx.fillRect(28, 36, 200, 284)
  hCtx.fillStyle = '#454545'
  hCtx.fillRect(28, 36, 200, 284)
  rCtx.fillStyle = '#D8D8D8'
  rCtx.fillRect(28, 36, 200, 284)

  // Raised wooden muntin lattice bars
  aCtx.strokeStyle = '#7A1B16'
  aCtx.lineWidth = 7
  hCtx.strokeStyle = '#E8E8E8'
  hCtx.lineWidth = 8
  for (let x = 28; x <= 228; x += 50) {
    aCtx.beginPath()
    aCtx.moveTo(x, 36)
    aCtx.lineTo(x, 320)
    aCtx.stroke()
    hCtx.beginPath()
    hCtx.moveTo(x, 36)
    hCtx.lineTo(x, 320)
    hCtx.stroke()
  }
  for (let y = 36; y <= 320; y += 56) {
    aCtx.beginPath()
    aCtx.moveTo(28, y)
    aCtx.lineTo(228, y)
    aCtx.stroke()
    hCtx.beginPath()
    hCtx.moveTo(28, y)
    hCtx.lineTo(228, y)
    hCtx.stroke()
  }

  // Gilded brass door trim & lower carved kick panel
  aCtx.strokeStyle = '#E2B44B'
  aCtx.lineWidth = 6
  aCtx.strokeRect(20, 28, 216, 300)
  aCtx.strokeRect(28, 348, 200, 136)

  hCtx.strokeStyle = '#FFFFFF'
  hCtx.lineWidth = 6
  hCtx.strokeRect(20, 28, 216, 300)
  hCtx.strokeRect(28, 348, 200, 136)

  rCtx.strokeStyle = '#323232'
  rCtx.lineWidth = 6
  rCtx.strokeRect(20, 28, 216, 300)
  rCtx.strokeRect(28, 348, 200, 136)

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 2.6)
}

/**
 * 7. Ancient Shu Oxidized Bronze Patina PBR (古蜀青铜绿锈云雷纹 — 亮铜脊线 + 哑光绿锈对比).
 */
export function createBronzePatinaPbr(repeatX = 3, repeatY = 3): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const grad = aCtx.createLinearGradient(0, 0, S, S)
  grad.addColorStop(0.0, '#2A5950')
  grad.addColorStop(0.45, '#3E7367')
  grad.addColorStop(0.75, '#4F5D46')
  grad.addColorStop(1.0, '#315950')
  aCtx.fillStyle = grad
  aCtx.fillRect(0, 0, S, S)

  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, S, S)

  rCtx.fillStyle = '#888888'
  rCtx.fillRect(0, 0, S, S)

  // Mottled antique mineral oxidation crusts (rough matte turquoise vs dark polished bronze)
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 31) * S
    const y = hash2(i, 37) * S
    const rad = 3 + hash2(i, 41) * 14
    const kind = i % 3
    if (kind === 0) {
      // Matte turquoise verdigris patina crust
      aCtx.fillStyle = 'rgba(92, 174, 152, 0.16)'
      hCtx.fillStyle = 'rgba(185, 185, 185, 0.22)'
      rCtx.fillStyle = 'rgba(215, 215, 215, 0.28)'
    } else if (kind === 1) {
      // Rubbed warm bronze gleam
      aCtx.fillStyle = 'rgba(130, 102, 58, 0.18)'
      hCtx.fillStyle = 'rgba(150, 150, 150, 0.18)'
      rCtx.fillStyle = 'rgba(55, 55, 55, 0.30)'
    } else {
      // Deep corrosion pit
      aCtx.fillStyle = 'rgba(18, 38, 34, 0.18)'
      hCtx.fillStyle = 'rgba(40, 40, 40, 0.24)'
      rCtx.fillStyle = 'rgba(165, 165, 165, 0.22)'
    }
    aCtx.beginPath()
    aCtx.arc(x, y, rad, 0, Math.PI * 2)
    aCtx.fill()
    hCtx.beginPath()
    hCtx.arc(x, y, rad, 0, Math.PI * 2)
    hCtx.fill()
    rCtx.beginPath()
    rCtx.arc(x, y, rad, 0, Math.PI * 2)
    rCtx.fill()
  }

  // Engraved Ancient Shu Cloud-Thunder spiral motifs (云雷纹浮雕法线)
  aCtx.strokeStyle = 'rgba(208, 176, 102, 0.24)'
  aCtx.lineWidth = 3
  hCtx.strokeStyle = 'rgba(240, 240, 240, 0.55)'
  hCtx.lineWidth = 4
  rCtx.strokeStyle = 'rgba(48, 48, 48, 0.65)'
  rCtx.lineWidth = 4
  for (let y = 24; y < S; y += 84) {
    for (let x = 24; x < S; x += 84) {
      for (const inset of [0, 12, 22]) {
        const size = 56 - inset * 2
        if (size <= 6) continue
        aCtx.strokeRect(x + inset, y + inset, size, size)
        hCtx.strokeRect(x + inset, y + inset, size, size)
        rCtx.strokeRect(x + inset, y + inset, size, size)
      }
    }
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 3.0)
}

/**
 * 8. Ancient Hammered 24K Gold Foil PBR (古蜀锤揲黄金面具金箔 — 细微锤痕法线与绸缎金光).
 */
export function createHammeredGoldPbr(repeatX = 2, repeatY = 2): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const grad = aCtx.createLinearGradient(0, 0, S, S)
  grad.addColorStop(0.0, '#F5CA54')
  grad.addColorStop(0.5, '#E4B138')
  grad.addColorStop(1.0, '#F8D46B')
  aCtx.fillStyle = grad
  aCtx.fillRect(0, 0, S, S)

  hCtx.fillStyle = '#909090'
  hCtx.fillRect(0, 0, S, S)

  rCtx.fillStyle = '#3C3C3C'
  rCtx.fillRect(0, 0, S, S)

  // Subtle hand-hammered artisanal dimples
  for (let i = 0; i < 950; i++) {
    const x = hash2(i, 53) * S
    const y = hash2(i, 59) * S
    const r = 6 + hash2(i, 61) * 14
    const hg = hCtx.createRadialGradient(x, y, 1, x, y, r)
    hg.addColorStop(0, 'rgba(70, 70, 70, 0.25)')
    hg.addColorStop(0.75, 'rgba(175, 175, 175, 0.16)')
    hg.addColorStop(1, 'rgba(144, 144, 144, 0)')
    hCtx.fillStyle = hg
    hCtx.beginPath()
    hCtx.arc(x, y, r, 0, Math.PI * 2)
    hCtx.fill()

    rCtx.fillStyle = i % 2 === 0 ? 'rgba(38, 38, 38, 0.2)' : 'rgba(92, 92, 92, 0.18)'
    rCtx.beginPath()
    rCtx.arc(x, y, r * 0.7, 0, Math.PI * 2)
    rCtx.fill()
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 1.4)
}

/**
 * 9. Sanxingdui New Museum Rammed-Earth / Sandstone Architectural Facade PBR.
 */
export function createSandstoneFacadePbr(repeatX = 6, repeatY = 3): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const grad = aCtx.createLinearGradient(0, 0, 0, S)
  grad.addColorStop(0, '#CABBA3')
  grad.addColorStop(0.5, '#B9A78E')
  grad.addColorStop(1, '#A49279')
  aCtx.fillStyle = grad
  aCtx.fillRect(0, 0, S, S)

  hCtx.fillStyle = '#B8B8B8'
  hCtx.fillRect(0, 0, S, S)
  rCtx.fillStyle = '#D4D4D4'
  rCtx.fillRect(0, 0, S, S)

  // Horizontal rammed-earth geological strata
  for (let y = 0; y < S; y += 20) {
    const shade = hash2(y, 71)
    aCtx.fillStyle = shade > 0.5 ? 'rgba(255, 245, 226, 0.08)' : 'rgba(65, 50, 35, 0.11)'
    aCtx.fillRect(0, y, S, 8)
    hCtx.fillStyle = shade > 0.5 ? 'rgba(205, 205, 205, 0.3)' : 'rgba(90, 90, 90, 0.3)'
    hCtx.fillRect(0, y, S, 6)
  }

  // Crisp architectural curtain-wall panel reveal joints
  for (let x = 0; x < S; x += 128) {
    aCtx.fillStyle = 'rgba(54, 42, 30, 0.28)'
    aCtx.fillRect(x, 0, 3, S)
    hCtx.fillStyle = '#202020'
    hCtx.fillRect(x, 0, 4, S)
  }
  for (let y = 0; y < S; y += 128) {
    aCtx.fillStyle = 'rgba(54, 42, 30, 0.22)'
    aCtx.fillRect(0, y, S, 3)
    hCtx.fillStyle = '#262626'
    hCtx.fillRect(0, y, S, 4)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 2.4)
}

/**
 * 10. Modern Museum Polished Obsidian Terrazzo Floor PBR (黑金水磨石地面 — 镜面抛光与黄铜嵌条).
 */
export function createMuseumTerrazzoPbr(repeatX = 20, repeatY = 20): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  aCtx.fillStyle = '#1D222B'
  aCtx.fillRect(0, 0, S, S)
  hCtx.fillStyle = '#C8C8C8'
  hCtx.fillRect(0, 0, S, S)
  // Low roughness (~0.24) so the floor catches rich IBL reflections of relics & spotlights
  rCtx.fillStyle = '#3E3E3E'
  rCtx.fillRect(0, 0, S, S)

  // Mineral stone flecks
  for (let i = 0; i < 2200; i++) {
    const x = hash2(i, 83) * S
    const y = hash2(i, 89) * S
    const sz = 1.5 + hash2(i, 97) * 3.5
    const gold = i % 7 === 0
    aCtx.fillStyle = gold ? 'rgba(218, 178, 92, 0.16)' : 'rgba(175, 192, 210, 0.09)'
    aCtx.fillRect(x, y, sz, sz)
    rCtx.fillStyle = gold ? 'rgba(25, 25, 25, 0.4)' : 'rgba(86, 86, 86, 0.25)'
    rCtx.fillRect(x, y, sz, sz)
  }

  // Sleek brass-inlaid large-format floor grid
  aCtx.strokeStyle = 'rgba(205, 165, 84, 0.34)'
  aCtx.lineWidth = 4
  aCtx.strokeRect(2, 2, S - 4, S - 4)
  hCtx.strokeStyle = '#555555'
  hCtx.lineWidth = 4
  hCtx.strokeRect(2, 2, S - 4, S - 4)
  rCtx.strokeStyle = '#242424'
  rCtx.lineWidth = 4
  rCtx.strokeRect(2, 2, S - 4, S - 4)

  aCtx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
  aCtx.lineWidth = 2
  aCtx.beginPath()
  aCtx.moveTo(S / 2, 0)
  aCtx.lineTo(S / 2, S)
  aCtx.moveTo(0, S / 2)
  aCtx.lineTo(S, S / 2)
  aCtx.stroke()

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 1.6)
}

/**
 * 11. Archaeological Excavation Soil PBR (古蜀祭祀坑考古探方土层).
 */
export function createExcavationSoilPbr(repeatX = 6, repeatY = 2): PbrTextureSet {
  const S = 512
  const [albedo, aCtx] = makeCanvas(S, S)
  const [height, hCtx] = makeCanvas(S, S)
  const [rough, rCtx] = makeCanvas(S, S)

  const bands = ['#8D6F52', '#7B5D41', '#997A5A', '#6C5037', '#866749', '#614730']
  const bh = S / bands.length
  bands.forEach((col, i) => {
    aCtx.fillStyle = col
    aCtx.fillRect(0, i * bh, S, bh + 1)
  })
  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, S, S)
  rCtx.fillStyle = '#EFEFEF'
  rCtx.fillRect(0, 0, S, S)

  for (let i = 0; i < 4500; i++) {
    const x = hash2(i, 101) * S
    const y = hash2(i, 103) * S
    const w = 2 + hash2(i, 107) * 6
    const h = 1.5 + hash2(i, 109) * 3
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(240, 215, 180, 0.09)' : 'rgba(30, 18, 10, 0.14)'
    aCtx.fillRect(x, y, w, h)
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(215, 215, 215, 0.35)' : 'rgba(40, 40, 40, 0.35)'
    hCtx.fillRect(x, y, w, h)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 3.2)
}

/**
 * 12. Seamless Tileable Animated Water Ripple Normal Map (流动水波法线贴图).
 */
export function createWaterNormalTexture(repeatX = 14, repeatY = 4): THREE.CanvasTexture {
  const S = 256
  const [height, hCtx] = makeCanvas(S, S)
  const img = hCtx.createImageData(S, S)
  const data = img.data

  for (let y = 0; y < S; y++) {
    const v = (y / S) * Math.PI * 2
    for (let x = 0; x < S; x++) {
      const u = (x / S) * Math.PI * 2
      // Multi-frequency seamless periodic wave superposition
      const w1 = Math.sin(u * 2 + v * 1) * 0.32
      const w2 = Math.cos(u * 3 - v * 2) * 0.25
      const w3 = Math.sin(u * 5 + v * 4) * 0.18
      const w4 = Math.cos(u * 7 - v * 6) * 0.12
      const w5 = Math.sin(u * 11 + v * 9) * 0.07
      const val = Math.max(0, Math.min(255, Math.round(((w1 + w2 + w3 + w4 + w5) * 0.5 + 0.5) * 255)))
      const idx = (y * S + x) * 4
      data[idx] = val
      data[idx + 1] = val
      data[idx + 2] = val
      data[idx + 3] = 255
    }
  }
  hCtx.putImageData(img, 0, 0)
  const normalCanvas = heightCanvasToNormalCanvas(height, 2.2)
  return configureTexture(normalCanvas, repeatX, repeatY, false)
}

/**
 * 13. Soft Baked-Style Contact Shadow / Ground Ambient Occlusion Texture.
 * Grounds palaces, columns, bronze pedestals, and showcases so they never look like floating CG blocks.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 256
  const [canvas, ctx] = makeCanvas(S, S)
  ctx.clearRect(0, 0, S, S)

  const grad = ctx.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S * 0.5)
  grad.addColorStop(0.0, 'rgba(6, 8, 12, 0.72)')
  grad.addColorStop(0.55, 'rgba(6, 8, 12, 0.42)')
  grad.addColorStop(0.82, 'rgba(6, 8, 12, 0.12)')
  grad.addColorStop(1.0, 'rgba(6, 8, 12, 0.0)')

  ctx.fillStyle = grad
  ctx.fillRect(0, 0, S, S)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * 14. Soft Radial Sprite Texture for Volumetric Dust Motes & Lantern Halos.
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const S = 128
  const [canvas, ctx] = makeCanvas(S, S)
  const grad = ctx.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2)
  grad.addColorStop(0.0, 'rgba(255, 250, 232, 1.0)')
  grad.addColorStop(0.3, 'rgba(255, 232, 180, 0.55)')
  grad.addColorStop(0.68, 'rgba(255, 200, 120, 0.14)')
  grad.addColorStop(1.0, 'rgba(255, 190, 100, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, S, S)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * 15. Soft Fresnel Volumetric Light Shaft Shader Material (博物馆丁达尔光束).
 */
export function createVolumetricBeamMaterial(colorHex: number, opacity = 0.14): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edgeFade = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);
        float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.68, vUv.y);
        float alpha = edgeFade * verticalFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  })
}

/**
 * Imperial gold-on-lapis palace signboard plaque (宫殿御匾).
 */
export function createPlaqueTexture(title: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256)
  ctx.fillStyle = '#122645'
  ctx.fillRect(0, 0, 512, 256)

  ctx.strokeStyle = '#E8BE54'
  ctx.lineWidth = 18
  ctx.strokeRect(12, 12, 488, 232)
  ctx.strokeStyle = '#9E2B22'
  ctx.lineWidth = 6
  ctx.strokeRect(28, 28, 456, 200)

  ctx.fillStyle = '#FCE394'
  ctx.font = 'bold 104px "Noto Serif SC", "Songti SC", "Microsoft YaHei", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 256, 132)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/**
 * Sleek dark-bronze museum gallery signboard plaque (三星堆展厅铭牌).
 */
export function createMuseumSignTexture(title: string, subtitle = ''): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 320)
  const grad = ctx.createLinearGradient(0, 0, 1024, 320)
  grad.addColorStop(0, '#162229')
  grad.addColorStop(1, '#0D151B')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 320)

  ctx.strokeStyle = '#D9AA4E'
  ctx.lineWidth = 10
  ctx.strokeRect(14, 14, 996, 292)

  ctx.fillStyle = '#3E9684'
  ctx.fillRect(46, 46, 14, 228)

  ctx.fillStyle = '#F7DC94'
  ctx.font = 'bold 92px "Noto Serif SC", "Microsoft YaHei", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 532, subtitle ? 128 : 164)

  if (subtitle) {
    ctx.fillStyle = '#9ED8CA'
    ctx.font = '44px "Inter", "Microsoft YaHei", sans-serif'
    ctx.fillText(subtitle, 532, 232)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/**
 * Legacy helper retained for fallback compatibility.
 */
export function createSkyDomeTexture(preset: LightingPreset): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 512)
  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  if (preset === 'morning') {
    grad.addColorStop(0.0, '#3C6BA8')
    grad.addColorStop(0.45, '#86B1DC')
    grad.addColorStop(0.75, '#F5D6AA')
    grad.addColorStop(1.0, '#D4B694')
  } else if (preset === 'sunset') {
    grad.addColorStop(0.0, '#1B2246')
    grad.addColorStop(0.35, '#4E3A63')
    grad.addColorStop(0.62, '#C8644C')
    grad.addColorStop(0.82, '#F7BE72')
    grad.addColorStop(1.0, '#6A4034')
  } else {
    grad.addColorStop(0.0, '#2B62AE')
    grad.addColorStop(0.45, '#64A0DE')
    grad.addColorStop(0.78, '#DCEAF4')
    grad.addColorStop(1.0, '#CFC9B8')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 512)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
