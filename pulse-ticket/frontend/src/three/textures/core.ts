import * as THREE from 'three'

export interface PbrTextureSet {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  dispose: () => void
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

export function configureTexture(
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
export function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

/**
 * Converts a grayscale heightfield canvas into an OpenGL tangent-space Normal Map
 * using a seamless wrapping Sobel operator.
 */
export function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.6
): HTMLCanvasElement {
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

export function buildPbrSet(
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
 * Shared Hammered 24K Gold Foil PBR (used by both Forbidden City gilded accents & Sanxingdui gold relics).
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
 * Seamless Tileable Animated Water Ripple Normal Map.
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
 * Soft Baked-Style Contact Shadow / Ground Ambient Occlusion Texture.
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
 * Soft Radial Sprite Texture for Volumetric Dust Motes & Lantern Halos.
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
 * Soft Fresnel Volumetric Light Shaft Shader Material.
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
