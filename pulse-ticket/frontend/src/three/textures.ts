import * as THREE from 'three'
import type { LightingPreset } from './types'

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function configureRepeatTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 4
  return tex
}

/**
 * Imperial yellow glazed roof tiles (黄色琉璃瓦) with cylindrical ribs and drip-tile borders.
 */
export function createGlazedTileTexture(repeatX = 10, repeatY = 6): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#C98A1B'
  ctx.fillRect(0, 0, 256, 256)

  const colCount = 8
  const colW = 256 / colCount
  for (let i = 0; i < colCount; i++) {
    const x = i * colW
    const grad = ctx.createLinearGradient(x, 0, x + colW, 0)
    grad.addColorStop(0.0, '#8D5B0A')
    grad.addColorStop(0.22, '#D99E26')
    grad.addColorStop(0.45, '#F5C954')
    grad.addColorStop(0.75, '#C48414')
    grad.addColorStop(1.0, '#7B4C07')
    ctx.fillStyle = grad
    ctx.fillRect(x, 0, colW, 256)
  }

  // Horizontal tile lap seams
  const rowCount = 8
  const rowH = 256 / rowCount
  for (let r = 0; r < rowCount; r++) {
    const y = r * rowH
    ctx.fillStyle = 'rgba(70, 38, 4, 0.35)'
    ctx.fillRect(0, y, 256, 3)
    ctx.fillStyle = 'rgba(255, 240, 180, 0.22)'
    ctx.fillRect(0, y + 3, 256, 2)
  }

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Forbidden City crimson-vermilion palace wall (故宫朱红宫墙).
 */
export function createPalaceWallTexture(repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#9E2B22')
  grad.addColorStop(0.6, '#8F241D')
  grad.addColorStop(1, '#781D18')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Subtle plaster grain
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256
    const y = (i * 137) % 256
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,200,0.035)' : 'rgba(40,8,5,0.05)'
    ctx.fillRect(x, y, 3, 2)
  }

  // Faint masonry courses
  ctx.strokeStyle = 'rgba(65, 14, 10, 0.12)'
  ctx.lineWidth = 1
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(256, y)
    ctx.stroke()
  }

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Courtyard imperial paving stone (太和广场灰砖铺地).
 */
export function createCourtyardBrickTexture(repeatX = 42, repeatY = 56): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#B8B0A0'
  ctx.fillRect(0, 0, 256, 256)

  const rows = 8
  const cols = 4
  const h = 256 / rows
  const w = 256 / cols
  const tones = ['#C2BAA9', '#B6AE9E', '#CCC5B4', '#AFA798', '#BEB7A7']

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (w / 2)
    for (let c = -1; c <= cols; c++) {
      const bx = c * w + offset
      const by = r * h
      ctx.fillStyle = tones[(r * 5 + c + 10) % tones.length]
      ctx.fillRect(bx + 1, by + 1, w - 2, h - 2)
    }
  }

  ctx.strokeStyle = 'rgba(72, 66, 58, 0.28)'
  ctx.lineWidth = 1.5
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath()
    ctx.moveTo(0, r * h)
    ctx.lineTo(256, r * h)
    ctx.stroke()
  }

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * White Hanbaiyu marble (汉白玉须弥座与栏板纹理).
 */
export function createMarbleTexture(repeatX = 6, repeatY = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  const grad = ctx.createLinearGradient(0, 0, 256, 256)
  grad.addColorStop(0, '#F5F0E6')
  grad.addColorStop(0.5, '#EAE2D4')
  grad.addColorStop(1, '#F2ECE0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Subtle marble veins
  ctx.strokeStyle = 'rgba(175, 165, 150, 0.22)'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 8; i++) {
    ctx.beginPath()
    ctx.moveTo(0, i * 34 + 10)
    ctx.bezierCurveTo(85, i * 34 - 8, 170, i * 34 + 26, 256, i * 34 + 6)
    ctx.stroke()
  }

  // Subtle carved block lines
  ctx.strokeStyle = 'rgba(135, 125, 112, 0.22)'
  ctx.lineWidth = 1
  ctx.strokeRect(4, 4, 248, 120)
  ctx.strokeRect(4, 132, 248, 120)

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Qing Imperial Hexi architectural eaves painting (青绿金龙和玺彩绘额枋).
 */
export function createHexiPaintingTexture(repeatX = 8, repeatY = 1): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64)
  // Deep ultramarine + malachite alternating bands
  ctx.fillStyle = '#183A5A'
  ctx.fillRect(0, 0, 256, 36)
  ctx.fillStyle = '#1A5E4B'
  ctx.fillRect(0, 36, 256, 28)

  // Gold horizontal borders
  ctx.fillStyle = '#E6B84C'
  ctx.fillRect(0, 0, 256, 4)
  ctx.fillRect(0, 34, 256, 4)
  ctx.fillRect(0, 60, 256, 4)

  // Repeating ornamental gold lotus/dragon medallions
  for (let x = 16; x < 256; x += 64) {
    ctx.strokeStyle = '#F3CC67'
    ctx.lineWidth = 2
    ctx.strokeRect(x - 10, 8, 44, 22)
    ctx.fillStyle = '#D13F31'
    ctx.beginPath()
    ctx.arc(x + 12, 19, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#F8DC88'
    ctx.beginPath()
    ctx.arc(x + 12, 19, 8.5, 0, Math.PI * 2)
    ctx.stroke()

    // Lower bracket rhythm (斗拱)
    ctx.fillStyle = '#D9A738'
    ctx.fillRect(x - 8, 42, 12, 14)
    ctx.fillRect(x + 20, 42, 12, 14)
    ctx.fillStyle = '#A82E25'
    ctx.fillRect(x + 6, 44, 12, 12)
  }

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Traditional imperial palace lattice door panes (朱漆菱花隔扇门).
 */
export function createDoorLatticeTexture(repeatX = 6, repeatY = 1): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256)
  // Base vermilion panel
  ctx.fillStyle = '#7E1E19'
  ctx.fillRect(0, 0, 128, 256)

  // Upper warm paper lattice section
  ctx.fillStyle = '#D9B67E'
  ctx.fillRect(14, 18, 100, 142)

  // Lattice bars
  ctx.strokeStyle = '#7C1D18'
  ctx.lineWidth = 4
  for (let x = 14; x <= 114; x += 25) {
    ctx.beginPath()
    ctx.moveTo(x, 18)
    ctx.lineTo(x, 160)
    ctx.stroke()
  }
  for (let y = 18; y <= 160; y += 28) {
    ctx.beginPath()
    ctx.moveTo(14, y)
    ctx.lineTo(114, y)
    ctx.stroke()
  }

  // Gold frame accents
  ctx.strokeStyle = '#D9A944'
  ctx.lineWidth = 3
  ctx.strokeRect(10, 14, 108, 150)
  ctx.strokeRect(14, 174, 100, 68)

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Imperial gold-on-lapis palace signboard plaque (宫殿御匾).
 */
export function createPlaqueTexture(title: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128)
  ctx.fillStyle = '#14294A'
  ctx.fillRect(0, 0, 256, 128)

  // Ornate double gold border
  ctx.strokeStyle = '#E8BE54'
  ctx.lineWidth = 10
  ctx.strokeRect(6, 6, 244, 116)
  ctx.strokeStyle = '#9E2B22'
  ctx.lineWidth = 3
  ctx.strokeRect(14, 14, 228, 100)

  ctx.fillStyle = '#FBE08B'
  ctx.font = 'bold 54px "Noto Serif SC", "Songti SC", "Microsoft YaHei", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 128, 66)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * Smooth atmospheric sky dome gradient for Morning / Noon / Sunset.
 */
export function createSkyDomeTexture(preset: LightingPreset): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 512)
  const grad = ctx.createLinearGradient(0, 0, 0, 512)

  if (preset === 'morning') {
    grad.addColorStop(0.0, '#3C6BA8')
    grad.addColorStop(0.38, '#7CA8D6')
    grad.addColorStop(0.62, '#EED6B5')
    grad.addColorStop(0.76, '#F7D9AC')
    grad.addColorStop(1.0, '#D4B694')
  } else if (preset === 'sunset') {
    grad.addColorStop(0.0, '#1B2246')
    grad.addColorStop(0.32, '#4E3A63')
    grad.addColorStop(0.55, '#B75547')
    grad.addColorStop(0.72, '#F29D52')
    grad.addColorStop(0.84, '#F9C97C')
    grad.addColorStop(1.0, '#784838')
  } else {
    // noon
    grad.addColorStop(0.0, '#2B62AE')
    grad.addColorStop(0.38, '#5C98D8')
    grad.addColorStop(0.66, '#BDD8F2')
    grad.addColorStop(0.80, '#E9EFEA')
    grad.addColorStop(1.0, '#D4CEBE')
  }

  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 512)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Ancient Shu oxidized bronze patina texture (古蜀青铜绿锈与铜纹).
 */
export function createBronzePatinaTexture(repeatX = 3, repeatY = 3): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  const grad = ctx.createLinearGradient(0, 0, 256, 256)
  grad.addColorStop(0.0, '#2e5d54')
  grad.addColorStop(0.45, '#3f7368')
  grad.addColorStop(0.75, '#4b5b49')
  grad.addColorStop(1.0, '#375e56')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Mottled antique bronze oxidation patches
  for (let i = 0; i < 650; i++) {
    const x = (i * 89) % 256
    const y = (i * 149) % 256
    const r = 3 + (i % 9)
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 165, 146, 0.16)' : i % 3 === 1 ? 'rgba(95, 76, 46, 0.18)' : 'rgba(22, 44, 39, 0.15)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle engraved cloud-thunder spirals (云雷纹)
  ctx.strokeStyle = 'rgba(205, 178, 114, 0.16)'
  ctx.lineWidth = 2
  for (let y = 16; y < 256; y += 64) {
    for (let x = 16; x < 256; x += 64) {
      ctx.strokeRect(x, y, 36, 36)
      ctx.strokeRect(x + 8, y + 8, 20, 20)
    }
  }

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Sanxingdui New Museum warm sandstone / rammed-earth architectural facade (堆列三星夯土砂岩幕墙).
 */
export function createSandstoneFacadeTexture(repeatX = 6, repeatY = 3): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#c7b8a0')
  grad.addColorStop(0.5, '#b8a68d')
  grad.addColorStop(1, '#a39179')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Layered horizontal rammed-earth striations
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(255, 245, 225, 0.08)' : 'rgba(65, 52, 38, 0.11)'
    ctx.fillRect(0, y, 256, 6)
  }
  // Vertical architectural cladding joints
  ctx.strokeStyle = 'rgba(60, 48, 35, 0.22)'
  ctx.lineWidth = 1.5
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 256)
    ctx.stroke()
  }

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Modern museum dark obsidian terrazzo floor with bronze inlay lines (博物馆黑金水磨石展厅地面).
 */
export function createMuseumTerrazzoTexture(repeatX = 24, repeatY = 24): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#242933'
  ctx.fillRect(0, 0, 256, 256)

  // Fine mineral terrazzo flecks
  for (let i = 0; i < 900; i++) {
    const x = (i * 67) % 256
    const y = (i * 131) % 256
    ctx.fillStyle = i % 5 === 0 ? 'rgba(212, 175, 95, 0.12)' : 'rgba(180, 195, 210, 0.08)'
    ctx.fillRect(x, y, 2, 2)
  }

  // Sleek large-format floor slab joints with faint bronze trim
  ctx.strokeStyle = 'rgba(185, 148, 76, 0.25)'
  ctx.lineWidth = 2
  ctx.strokeRect(2, 2, 252, 252)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(128, 0)
  ctx.lineTo(128, 256)
  ctx.moveTo(0, 128)
  ctx.lineTo(256, 128)
  ctx.stroke()

  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Archaeological excavation trench soil stratification (古蜀祭祀坑考古探方夯土剖面).
 */
export function createExcavationSoilTexture(repeatX = 6, repeatY = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  const bands = ['#8d6f52', '#7d5f43', '#997a5a', '#6f533a', '#87684b', '#634932']
  const bandH = 256 / bands.length
  bands.forEach((col, i) => {
    ctx.fillStyle = col
    ctx.fillRect(0, i * bandH, 256, bandH + 1)
  })
  for (let i = 0; i < 1200; i++) {
    const x = (i * 53) % 256
    const y = (i * 97) % 256
    ctx.fillStyle = i % 2 === 0 ? 'rgba(240, 215, 180, 0.08)' : 'rgba(35, 22, 12, 0.12)'
    ctx.fillRect(x, y, 4, 2)
  }
  return configureRepeatTexture(canvas, repeatX, repeatY)
}

/**
 * Sleek dark-bronze museum gallery signboard plaque (三星堆展厅铭牌).
 */
export function createMuseumSignTexture(title: string, subtitle = ''): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160)
  const grad = ctx.createLinearGradient(0, 0, 512, 160)
  grad.addColorStop(0, '#18242b')
  grad.addColorStop(1, '#10181f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 160)

  ctx.strokeStyle = '#d4a64a'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 144)

  // Subtle turquoise accent bar
  ctx.fillStyle = '#3c8c7c'
  ctx.fillRect(24, 24, 8, 112)

  ctx.fillStyle = '#f5d98e'
  ctx.font = 'bold 48px "Noto Serif SC", "Microsoft YaHei", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 266, subtitle ? 64 : 82)

  if (subtitle) {
    ctx.fillStyle = '#9dd4c6'
    ctx.font = '24px "Inter", "Microsoft YaHei", sans-serif'
    ctx.fillText(subtitle, 266, 116)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
