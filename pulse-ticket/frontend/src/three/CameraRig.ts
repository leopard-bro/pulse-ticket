import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { CameraMode, CameraPreset, VirtualSceneHandle } from './types'

export interface CameraTelemetry {
  x: number
  y: number
  z: number
  yaw: number
  mode: CameraMode
  zoneName: string
  pointerLocked: boolean
}

interface TransitionAnim {
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
  elapsed: number
  duration: number
  targetMode: CameraMode
  endFpPose?: { x: number; y: number; z: number; yaw: number; pitch: number }
}

const EYE_HEIGHT = 1.75
const PLAYER_RADIUS = 0.85
const BASE_WALK_SPEED = 11.0
const SPRINT_MULTIPLIER = 1.75

/**
 * Unified Dual-Mode Camera Controller:
 * - First-Person: WASD/Arrows + Shift sprint + Drag-to-look + optional PointerLock + AABB wall-sliding + stairs/bridge elevation
 * - Panoramic: OrbitControls 360° orbit / zoom / pan + 4 one-click presets
 * - Smooth cubicOut camera flight when switching modes or teleporting to landmarks
 */
export class CameraRig {
  private readonly camera: THREE.PerspectiveCamera
  private readonly domElement: HTMLElement
  private readonly sceneHandle: VirtualSceneHandle
  private readonly orbit: OrbitControls

  private mode: CameraMode = 'first-person'
  private fpX: number
  private fpY: number
  private fpZ: number
  private fpYaw: number
  private fpPitch: number

  private readonly keysPressed = new Set<string>()
  private isDragging = false
  private pointerLocked = false
  private lastPointerX = 0
  private lastPointerY = 0
  private downPointerX = 0
  private downPointerY = 0
  private activeTransition: TransitionAnim | null = null

  private readonly onHotspotClick?: (clientX: number, clientY: number) => void
  private readonly onModeChange?: (mode: CameraMode) => void
  private readonly onPointerLockChange?: (locked: boolean) => void

  private readonly tempLookTarget = new THREE.Vector3()
  private readonly tempCurrentPos = new THREE.Vector3()

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    sceneHandle: VirtualSceneHandle,
    callbacks: {
      onHotspotClick?: (clientX: number, clientY: number) => void
      onModeChange?: (mode: CameraMode) => void
      onPointerLockChange?: (locked: boolean) => void
    } = {}
  ) {
    this.camera = camera
    this.domElement = domElement
    this.sceneHandle = sceneHandle
    this.onHotspotClick = callbacks.onHotspotClick
    this.onModeChange = callbacks.onModeChange
    this.onPointerLockChange = callbacks.onPointerLockChange

    this.camera.rotation.order = 'YXZ'

    const sp = sceneHandle.spawnPoint
    this.fpX = sp.x
    this.fpZ = sp.z
    this.fpY = sceneHandle.getGroundHeight(sp.x, sp.z) + EYE_HEIGHT
    this.fpYaw = sp.yaw
    this.fpPitch = sp.pitch

    this.orbit = new OrbitControls(this.camera, this.domElement)
    this.orbit.enableDamping = true
    this.orbit.dampingFactor = 0.08
    this.orbit.minDistance = 16
    this.orbit.maxDistance = 230
    this.orbit.maxPolarAngle = Math.PI * 0.475
    this.orbit.minPolarAngle = 0.12
    this.orbit.panSpeed = 0.9
    this.orbit.enabled = false

    this.applyFpPoseImmediately()
    this.bindEvents()
  }

  public getMode(): CameraMode {
    return this.mode
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked
  }

  public getTelemetry(): CameraTelemetry {
    let x = this.fpX
    let y = this.fpY
    let z = this.fpZ
    let yaw = this.fpYaw

    if (this.mode === 'panoramic') {
      x = this.orbit.target.x
      y = this.camera.position.y
      z = this.orbit.target.z
      const dir = new THREE.Vector3()
      this.camera.getWorldDirection(dir)
      yaw = Math.atan2(-dir.x, -dir.z)
    }

    return {
      x,
      y,
      z,
      yaw,
      mode: this.mode,
      zoneName: this.sceneHandle.getZoneName(x, z),
      pointerLocked: this.pointerLocked
    }
  }

  public requestPointerLock(): void {
    if (this.mode !== 'first-person') {
      this.setMode('first-person')
    }
    try {
      this.domElement.requestPointerLock?.()
    } catch {
      // Ignore if browser blocks programmatic pointer lock
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.()
    }
  }

  public toggleMode(): CameraMode {
    const next: CameraMode = this.mode === 'first-person' ? 'panoramic' : 'first-person'
    this.setMode(next)
    return next
  }

  public setMode(targetMode: CameraMode, presetOverride?: CameraPreset): void {
    if (targetMode === this.mode && !presetOverride) return

    this.exitPointerLock()
    this.isDragging = false

    const fromPos = this.camera.position.clone()
    const fromTarget = this.computeCurrentLookTarget()

    if (targetMode === 'panoramic') {
      const preset = presetOverride ?? this.sceneHandle.presets[0]
      const toPos = new THREE.Vector3(preset.position.x, preset.position.y, preset.position.z)
      const toTarget = new THREE.Vector3(preset.target.x, preset.target.y, preset.target.z)
      this.orbit.enabled = false
      this.activeTransition = {
        fromPos,
        toPos,
        fromTarget,
        toTarget,
        elapsed: 0,
        duration: 0.85,
        targetMode: 'panoramic'
      }
    } else {
      const groundY = this.sceneHandle.getGroundHeight(this.fpX, this.fpZ)
      this.fpY = groundY + EYE_HEIGHT
      const toPos = new THREE.Vector3(this.fpX, this.fpY, this.fpZ)
      const lookDir = this.directionFromYawPitch(this.fpYaw, this.fpPitch)
      const toTarget = toPos.clone().addScaledVector(lookDir, 18)
      this.orbit.enabled = false
      this.activeTransition = {
        fromPos,
        toPos,
        fromTarget,
        toTarget,
        elapsed: 0,
        duration: 0.85,
        targetMode: 'first-person',
        endFpPose: {
          x: this.fpX,
          y: this.fpY,
          z: this.fpZ,
          yaw: this.fpYaw,
          pitch: this.fpPitch
        }
      }
    }

    this.mode = targetMode
    this.onModeChange?.(targetMode)
  }

  public flyToPreset(preset: CameraPreset): void {
    this.exitPointerLock()
    const fromPos = this.camera.position.clone()
    const fromTarget = this.computeCurrentLookTarget()
    const toPos = new THREE.Vector3(preset.position.x, preset.position.y, preset.position.z)
    const toTarget = new THREE.Vector3(preset.target.x, preset.target.y, preset.target.z)

    this.orbit.enabled = false
    this.activeTransition = {
      fromPos,
      toPos,
      fromTarget,
      toTarget,
      elapsed: 0,
      duration: 0.85,
      targetMode: 'panoramic'
    }
    if (this.mode !== 'panoramic') {
      this.mode = 'panoramic'
      this.onModeChange?.('panoramic')
    }
  }

  public teleportTo(standX: number, standZ: number, lookAtX: number, lookAtY: number, lookAtZ: number): void {
    const clamped = this.clampToBounds(standX, standZ)
    const groundY = this.sceneHandle.getGroundHeight(clamped.x, clamped.z)
    const eyeY = groundY + EYE_HEIGHT
    const dx = lookAtX - clamped.x
    const dy = lookAtY - eyeY
    const dz = lookAtZ - clamped.z
    const yaw = Math.atan2(-dx, -dz)
    const pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(Math.hypot(dx, dz), 0.1)), -0.75, 0.75)

    this.fpX = clamped.x
    this.fpY = eyeY
    this.fpZ = clamped.z
    this.fpYaw = yaw
    this.fpPitch = pitch

    const fromPos = this.camera.position.clone()
    const fromTarget = this.computeCurrentLookTarget()

    if (this.mode === 'panoramic') {
      const toTarget = new THREE.Vector3(lookAtX, Math.max(4, lookAtY * 0.65), lookAtZ)
      const toPos = new THREE.Vector3(clamped.x + 18, eyeY + 22, clamped.z + 22)
      this.orbit.enabled = false
      this.activeTransition = {
        fromPos,
        toPos,
        fromTarget,
        toTarget,
        elapsed: 0,
        duration: 0.8,
        targetMode: 'panoramic'
      }
    } else {
      const toPos = new THREE.Vector3(clamped.x, eyeY, clamped.z)
      const toTarget = new THREE.Vector3(lookAtX, lookAtY, lookAtZ)
      this.orbit.enabled = false
      this.activeTransition = {
        fromPos,
        toPos,
        fromTarget,
        toTarget,
        elapsed: 0,
        duration: 0.75,
        targetMode: 'first-person',
        endFpPose: { x: clamped.x, y: eyeY, z: clamped.z, yaw, pitch }
      }
    }
  }

  public update(delta: number): void {
    const dt = Math.min(delta, 0.05)

    if (this.activeTransition) {
      const anim = this.activeTransition
      anim.elapsed += dt
      const t = Math.min(1, anim.elapsed / anim.duration)
      const ease = 1 - Math.pow(1 - t, 3)

      this.tempCurrentPos.lerpVectors(anim.fromPos, anim.toPos, ease)
      this.tempLookTarget.lerpVectors(anim.fromTarget, anim.toTarget, ease)
      this.camera.position.copy(this.tempCurrentPos)
      this.camera.lookAt(this.tempLookTarget)

      if (t >= 1) {
        this.activeTransition = null
        if (anim.targetMode === 'panoramic') {
          this.orbit.target.copy(anim.toTarget)
          this.orbit.enabled = true
          this.orbit.update()
        } else if (anim.endFpPose) {
          this.fpX = anim.endFpPose.x
          this.fpY = anim.endFpPose.y
          this.fpZ = anim.endFpPose.z
          this.fpYaw = anim.endFpPose.yaw
          this.fpPitch = anim.endFpPose.pitch
          this.applyFpPoseImmediately()
        }
      }
      return
    }

    if (this.mode === 'panoramic') {
      this.orbit.update()
      // Keep orbit target comfortably within the Forbidden City perimeter
      const b = this.sceneHandle.worldBounds
      this.orbit.target.x = THREE.MathUtils.clamp(this.orbit.target.x, b.minX, b.maxX)
      this.orbit.target.z = THREE.MathUtils.clamp(this.orbit.target.z, b.minZ, b.maxZ)
      this.orbit.target.y = THREE.MathUtils.clamp(this.orbit.target.y, 0, 32)
      return
    }

    // First-person movement (WASD / Arrow keys + Shift sprint)
    let moveForward = 0
    let moveRight = 0
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) moveForward += 1
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) moveForward -= 1
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) moveRight += 1
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) moveRight -= 1

    if (moveForward !== 0 || moveRight !== 0) {
      const len = Math.hypot(moveForward, moveRight)
      moveForward /= len
      moveRight /= len

      const speed =
        (this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight'))
          ? BASE_WALK_SPEED * SPRINT_MULTIPLIER
          : BASE_WALK_SPEED

      const fx = -Math.sin(this.fpYaw)
      const fz = -Math.cos(this.fpYaw)
      const rx = Math.cos(this.fpYaw)
      const rz = -Math.sin(this.fpYaw)

      const dx = (fx * moveForward + rx * moveRight) * speed * dt
      const dz = (fz * moveForward + rz * moveRight) * speed * dt

      const footY = this.fpY - EYE_HEIGHT

      // Independent X and Z resolution for smooth wall-sliding
      const tryX = this.clampToBounds(this.fpX + dx, this.fpZ).x
      if (!this.collidesAt(tryX, this.fpZ, footY)) {
        this.fpX = tryX
      }
      const tryZ = this.clampToBounds(this.fpX, this.fpZ + dz).z
      if (!this.collidesAt(this.fpX, tryZ, footY)) {
        this.fpZ = tryZ
      }
    }

    // Smooth elevation interpolation over Golden Water Bridges and 3-tier marble staircases
    const targetEyeY = this.sceneHandle.getGroundHeight(this.fpX, this.fpZ) + EYE_HEIGHT
    this.fpY += (targetEyeY - this.fpY) * Math.min(1, dt * 12)
    this.applyFpPoseImmediately()
  }

  public dispose(): void {
    this.exitPointerLock()
    this.unbindEvents()
    this.orbit.dispose()
  }

  private applyFpPoseImmediately(): void {
    this.camera.position.set(this.fpX, this.fpY, this.fpZ)
    this.camera.rotation.set(this.fpPitch, this.fpYaw, 0, 'YXZ')
  }

  private directionFromYawPitch(yaw: number, pitch: number): THREE.Vector3 {
    const cosP = Math.cos(pitch)
    return new THREE.Vector3(-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP).normalize()
  }

  private computeCurrentLookTarget(): THREE.Vector3 {
    if (this.mode === 'panoramic' && this.orbit.enabled) {
      return this.orbit.target.clone()
    }
    const dir = new THREE.Vector3()
    this.camera.getWorldDirection(dir)
    return this.camera.position.clone().addScaledVector(dir, 20)
  }

  private clampToBounds(x: number, z: number): { x: number; z: number } {
    const b = this.sceneHandle.worldBounds
    return {
      x: THREE.MathUtils.clamp(x, b.minX, b.maxX),
      z: THREE.MathUtils.clamp(z, b.minZ, b.maxZ)
    }
  }

  private collidesAt(x: number, z: number, footY: number): boolean {
    for (const c of this.sceneHandle.colliders) {
      if (footY >= c.maxY) continue
      if (
        x + PLAYER_RADIUS > c.minX &&
        x - PLAYER_RADIUS < c.maxX &&
        z + PLAYER_RADIUS > c.minZ &&
        z - PLAYER_RADIUS < c.maxZ
      ) {
        return true
      }
    }
    return false
  }

  // ===== Event Handlers =====
  private readonly handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
    this.keysPressed.add(e.code)
  }

  private readonly handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code)
  }

  private readonly handleWindowBlur = () => {
    this.keysPressed.clear()
    this.isDragging = false
  }

  private readonly handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    this.downPointerX = e.clientX
    this.downPointerY = e.clientY
    if (this.mode === 'first-person' && !this.pointerLocked) {
      this.isDragging = true
      this.lastPointerX = e.clientX
      this.lastPointerY = e.clientY
    }
  }

  private readonly handlePointerMove = (e: PointerEvent) => {
    if (this.mode !== 'first-person' || this.activeTransition) return

    if (this.pointerLocked) {
      this.fpYaw -= e.movementX * 0.0022
      this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - e.movementY * 0.002, -1.05, 1.05)
      return
    }

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX
      const dy = e.clientY - this.lastPointerY
      this.lastPointerX = e.clientX
      this.lastPointerY = e.clientY
      this.fpYaw -= dx * 0.0042
      this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * 0.0034, -1.05, 1.05)
    }
  }

  private readonly handlePointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return
    const moved = Math.hypot(e.clientX - this.downPointerX, e.clientY - this.downPointerY)
    this.isDragging = false
    if (moved < 6 && !this.pointerLocked) {
      this.onHotspotClick?.(e.clientX, e.clientY)
    }
  }

  private readonly handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.domElement
    this.onPointerLockChange?.(this.pointerLocked)
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleWindowBlur)
    this.domElement.addEventListener('pointerdown', this.handlePointerDown)
    window.addEventListener('pointermove', this.handlePointerMove)
    window.addEventListener('pointerup', this.handlePointerUp)
    document.addEventListener('pointerlockchange', this.handlePointerLockChange)
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleWindowBlur)
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown)
    window.removeEventListener('pointermove', this.handlePointerMove)
    window.removeEventListener('pointerup', this.handlePointerUp)
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange)
  }
}
