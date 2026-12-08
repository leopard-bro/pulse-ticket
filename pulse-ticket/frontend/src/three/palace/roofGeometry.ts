import * as THREE from 'three'

/**
 * Builds an authentic curved Chinese imperial hip roof (举折庑殿顶 + 飞檐翘角)
 * using subdivided curved slope strips and gently upturned corner eaves.
 */
export function createHipRoofGeometry(
  baseWidth: number,
  baseDepth: number,
  ridgeLength: number,
  height: number,
  eaveLift = 0.42
): THREE.BufferGeometry {
  const hw = baseWidth / 2
  const hd = baseDepth / 2
  const hr = Math.max(0.05, Math.min(ridgeLength / 2, hw - 0.5))
  const bands = 5

  const positions: number[] = []
  const uvs: number[] = []

  const pushQuad = (
    p00: [number, number, number],
    p10: [number, number, number],
    p11: [number, number, number],
    p01: [number, number, number],
    uv00: [number, number],
    uv10: [number, number],
    uv11: [number, number],
    uv01: [number, number]
  ) => {
    positions.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01)
    uvs.push(...uv00, ...uv10, ...uv11, ...uv00, ...uv11, ...uv01)
  }

  const uW = baseWidth / 6.2
  const uD = baseDepth / 6.2
  const vMax = Math.max(1.2, Math.hypot(hd, height) / 4.2)

  const ringCorners = (t: number) => {
    const flare = Math.pow(1 - t, 3)
    const xOut = THREE.MathUtils.lerp(hw + flare * 0.45, hr, t)
    const zOut = THREE.MathUtils.lerp(hd + flare * 0.45, 0, t)
    const yMid = height * Math.pow(t, 1.38)
    const yCorner = yMid + flare * eaveLift
    return { xOut, zOut, yMid, yCorner }
  }

  for (let b = 0; b < bands; b++) {
    const t0 = b / bands
    const t1 = (b + 1) / bands
    const r0 = ringCorners(t0)
    const r1 = ringCorners(t1)

    const v0 = t0 * vMax
    const v1 = t1 * vMax

    const segsX = 4
    for (let s = 0; s < segsX; s++) {
      const a0 = -1 + (2 * s) / segsX
      const a1 = -1 + (2 * (s + 1)) / segsX

      const cornerFactor = (a: number) => Math.pow(Math.abs(a), 2.4)
      const y0a = THREE.MathUtils.lerp(r0.yMid, r0.yCorner, cornerFactor(a0))
      const y0b = THREE.MathUtils.lerp(r0.yMid, r0.yCorner, cornerFactor(a1))
      const y1a = THREE.MathUtils.lerp(r1.yMid, r1.yCorner, cornerFactor(a0))
      const y1b = THREE.MathUtils.lerp(r1.yMid, r1.yCorner, cornerFactor(a1))

      const u0a = (a0 + 1) * 0.5 * uW
      const u0b = (a1 + 1) * 0.5 * uW

      pushQuad(
        [a0 * r0.xOut, y0a, r0.zOut],
        [a1 * r0.xOut, y0b, r0.zOut],
        [a1 * r1.xOut, y1b, r1.zOut],
        [a0 * r1.xOut, y1a, r1.zOut],
        [u0a, v0],
        [u0b, v0],
        [u0b, v1],
        [u0a, v1]
      )

      pushQuad(
        [a1 * r0.xOut, y0b, -r0.zOut],
        [a0 * r0.xOut, y0a, -r0.zOut],
        [a0 * r1.xOut, y1a, -r1.zOut],
        [a1 * r1.xOut, y1b, -r1.zOut],
        [u0a, v0],
        [u0b, v0],
        [u0b, v1],
        [u0a, v1]
      )
    }

    const segsZ = 2
    for (let s = 0; s < segsZ; s++) {
      const c0 = -1 + (2 * s) / segsZ
      const c1 = -1 + (2 * (s + 1)) / segsZ

      const cf = (c: number) => Math.pow(Math.abs(c), 2.2)
      const y0a = THREE.MathUtils.lerp(r0.yMid, r0.yCorner, cf(c0))
      const y0b = THREE.MathUtils.lerp(r0.yMid, r0.yCorner, cf(c1))
      const y1a = THREE.MathUtils.lerp(r1.yMid, r1.yCorner, cf(c0))
      const y1b = THREE.MathUtils.lerp(r1.yMid, r1.yCorner, cf(c1))

      const u0a = (c0 + 1) * 0.5 * uD
      const u0b = (c1 + 1) * 0.5 * uD

      pushQuad(
        [r0.xOut, y0b, c1 * r0.zOut],
        [r0.xOut, y0a, c0 * r0.zOut],
        [r1.xOut, y1a, c0 * r1.zOut],
        [r1.xOut, y1b, c1 * r1.zOut],
        [u0a, v0],
        [u0b, v0],
        [u0b, v1],
        [u0a, v1]
      )

      pushQuad(
        [-r0.xOut, y0a, c0 * r0.zOut],
        [-r0.xOut, y0b, c1 * r0.zOut],
        [-r1.xOut, y1b, c1 * r1.zOut],
        [-r1.xOut, y1a, c0 * r1.zOut],
        [u0a, v0],
        [u0b, v0],
        [u0b, v1],
        [u0a, v1]
      )
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geom.computeVertexNormals()
  return geom
}

/**
 * Builds a 4-sided curved pyramidal Chinese pavilion roof (四角攒尖顶).
 */
export function createPyramidRoofGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  return createHipRoofGeometry(width, depth, 0.25, height, 0.52)
}
