import * as THREE from 'three'
import { buildPbrSet, hash2, makeCanvas, type PbrTextureSet } from './core'

/**
 * Ancient Shu Oxidized Bronze Patina PBR (古蜀青铜绿锈云雷纹).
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

  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 31) * S
    const y = hash2(i, 37) * S
    const rad = 3 + hash2(i, 41) * 14
    const kind = i % 3
    if (kind === 0) {
      aCtx.fillStyle = 'rgba(92, 174, 152, 0.16)'
      hCtx.fillStyle = 'rgba(185, 185, 185, 0.22)'
      rCtx.fillStyle = 'rgba(215, 215, 215, 0.28)'
    } else if (kind === 1) {
      aCtx.fillStyle = 'rgba(130, 102, 58, 0.18)'
      hCtx.fillStyle = 'rgba(150, 150, 150, 0.18)'
      rCtx.fillStyle = 'rgba(55, 55, 55, 0.30)'
    } else {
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
 * Sanxingdui New Museum Rammed-Earth / Sandstone Architectural Facade PBR.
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

  for (let y = 0; y < S; y += 20) {
    const shade = hash2(y, 71)
    aCtx.fillStyle = shade > 0.5 ? 'rgba(255, 245, 226, 0.08)' : 'rgba(65, 50, 35, 0.11)'
    aCtx.fillRect(0, y, S, 8)
    hCtx.fillStyle = shade > 0.5 ? 'rgba(205, 205, 205, 0.3)' : 'rgba(90, 90, 90, 0.3)'
    hCtx.fillRect(0, y, S, 6)
  }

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
 * Modern Museum Polished Obsidian Terrazzo Floor PBR (黑金水磨石地面).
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
  rCtx.fillStyle = '#3E3E3E'
  rCtx.fillRect(0, 0, S, S)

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
 * Archaeological Excavation Soil PBR (古蜀祭祀坑考古探方土层).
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
