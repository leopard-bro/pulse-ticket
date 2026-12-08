import * as THREE from 'three'
import { buildPbrSet, hash2, makeCanvas, type PbrTextureSet } from './core'

/**
 * Imperial Yellow Glazed Roof Tiles PBR (故宫黄色琉璃筒瓦 — 高反光釉面 + 真实瓦垄法线).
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
    const aGrad = aCtx.createLinearGradient(x, 0, x + colW, 0)
    aGrad.addColorStop(0.0, '#784A07')
    aGrad.addColorStop(0.16, '#B87B12')
    aGrad.addColorStop(0.42, '#EAA827')
    aGrad.addColorStop(0.54, '#F9D262')
    aGrad.addColorStop(0.76, '#CA8815')
    aGrad.addColorStop(1.0, '#6B4006')
    aCtx.fillStyle = aGrad
    aCtx.fillRect(x, 0, colW + 1, S)

    const hGrad = hCtx.createLinearGradient(x, 0, x + colW, 0)
    hGrad.addColorStop(0.0, '#1C1C1C')
    hGrad.addColorStop(0.2, '#888888')
    hGrad.addColorStop(0.5, '#F5F5F5')
    hGrad.addColorStop(0.8, '#888888')
    hGrad.addColorStop(1.0, '#1C1C1C')
    hCtx.fillStyle = hGrad
    hCtx.fillRect(x, 0, colW + 1, S)

    const rGrad = rCtx.createLinearGradient(x, 0, x + colW, 0)
    rGrad.addColorStop(0.0, '#9A9A9A')
    rGrad.addColorStop(0.24, '#444444')
    rGrad.addColorStop(0.5, '#2E2E2E')
    rGrad.addColorStop(0.76, '#444444')
    rGrad.addColorStop(1.0, '#9A9A9A')
    rCtx.fillStyle = rGrad
    rCtx.fillRect(x, 0, colW + 1, S)
  }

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

  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 1) * S
    const y = hash2(i, 2) * S
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 238, 175, 0.06)' : 'rgba(80, 40, 5, 0.06)'
    aCtx.fillRect(x, y, 4, 4)
  }

  return buildPbrSet(albedo, height, rough, repeatX, repeatY, 3.6)
}

/**
 * Forbidden City Weathered Vermilion Palace Wall PBR (故宫朱红宫墙).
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
 * Courtyard Imperial Stone Flagstones PBR (太和广场灰砖御地).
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

      const slabH = 175 + (idx % 5) * 12
      hCtx.fillStyle = `rgb(${slabH},${slabH},${slabH})`
      hCtx.fillRect(bx + 3, by + 3, w - 6, h - 6)

      const rVal = 170 + (idx % 4) * 14
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`
      rCtx.fillRect(bx + 3, by + 3, w - 6, h - 6)
    }
  }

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
 * White Hanbaiyu Marble PBR (汉白玉须弥座与栏板).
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

  const drawJoint = (x: number, y: number, w: number, h: number) => {
    aCtx.strokeStyle = 'rgba(128, 118, 104, 0.3)'
    aCtx.lineWidth = 2
    aCtx.strokeRect(x, y, w, h)

    hCtx.strokeStyle = '#383838'
    hCtx.lineWidth = 4
    hCtx.strokeRect(x, y, w, h)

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
 * Qing Imperial Hexi Architectural Painting & Dougong Bracket Band PBR (青绿金龙和玺彩画斗拱).
 */
export function createHexiPaintingPbr(repeatX = 8, repeatY = 1): PbrTextureSet {
  const S = 512
  const H = 128
  const [albedo, aCtx] = makeCanvas(S, H)
  const [height, hCtx] = makeCanvas(S, H)
  const [rough, rCtx] = makeCanvas(S, H)

  aCtx.fillStyle = '#163656'
  aCtx.fillRect(0, 0, S, 70)
  aCtx.fillStyle = '#185A47'
  aCtx.fillRect(0, 70, S, 58)

  hCtx.fillStyle = '#707070'
  hCtx.fillRect(0, 0, S, H)
  rCtx.fillStyle = '#9C9C9C'
  rCtx.fillRect(0, 0, S, H)

  for (const gy of [0, 66, 120]) {
    aCtx.fillStyle = '#E8BC52'
    aCtx.fillRect(0, gy, S, 8)
    hCtx.fillStyle = '#E5E5E5'
    hCtx.fillRect(0, gy, S, 8)
    rCtx.fillStyle = '#383838'
    rCtx.fillRect(0, gy, S, 8)
  }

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
 * Traditional Imperial Palace Lattice Doors PBR (朱漆菱花隔扇门).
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

  aCtx.fillStyle = '#DFC08A'
  aCtx.fillRect(28, 36, 200, 284)
  hCtx.fillStyle = '#454545'
  hCtx.fillRect(28, 36, 200, 284)
  rCtx.fillStyle = '#D8D8D8'
  rCtx.fillRect(28, 36, 200, 284)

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
