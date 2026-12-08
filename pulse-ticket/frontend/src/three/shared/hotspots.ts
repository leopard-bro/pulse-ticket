import * as THREE from 'three'
import type { VirtualTourHotspotVO } from '@/types/virtualTour'
import type { HotspotRuntime } from '../types'
import type { DisposableTracker } from './disposables'

export interface HotspotTheme {
  coreColor: number
  emissiveColor: number
  emissiveIntensity: number
  metalness: number
  ringColor: number
  ringOpacity: number
  beamColor: number
  beamOpacity: number
  outerRadius?: number
  ringRadius?: number
  beamHeight?: number
  beamOffsetY?: number
}

/**
 * Builds interactive 3D floating landmark markers (gem + ring + light beam + invisible raycast sphere)
 * shared across all virtual tour scenes.
 */
export function buildHotspotMarkers(
  scene: THREE.Scene,
  hotspotData: VirtualTourHotspotVO[],
  tracker: DisposableTracker,
  theme: HotspotTheme
): HotspotRuntime[] {
  const hotspots: HotspotRuntime[] = []
  const markerOuterGeom = tracker.track(new THREE.OctahedronGeometry(theme.outerRadius ?? 0.85, 0))
  const markerRingGeom = tracker.track(new THREE.TorusGeometry(theme.ringRadius ?? 1.35, 0.08, 10, 28))
  const markerBeamGeom = tracker.track(new THREE.CylinderGeometry(0.06, 0.14, theme.beamHeight ?? 3.2, 10))
  const markerHitGeom = tracker.track(new THREE.SphereGeometry(2.1, 10, 8))

  const markerCoreMat = tracker.track(
    new THREE.MeshStandardMaterial({
      color: theme.coreColor,
      emissive: new THREE.Color(theme.emissiveColor),
      emissiveIntensity: theme.emissiveIntensity,
      roughness: 0.18,
      metalness: theme.metalness
    })
  )
  const markerRingMat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: theme.ringColor,
      transparent: true,
      opacity: theme.ringOpacity
    })
  )
  const markerBeamMat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: theme.beamColor,
      transparent: true,
      opacity: theme.beamOpacity
    })
  )
  const markerHitMat = tracker.track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
  )

  const beamY = theme.beamOffsetY ?? -2.2

  for (const h of hotspotData) {
    const group = new THREE.Group()
    group.position.set(h.markerX, h.markerY, h.markerZ)

    const gem = new THREE.Mesh(markerOuterGeom, markerCoreMat)
    group.add(gem)

    const ring = new THREE.Mesh(markerRingGeom, markerRingMat)
    ring.rotation.x = Math.PI / 2
    group.add(ring)

    const beam = new THREE.Mesh(markerBeamGeom, markerBeamMat)
    beam.position.y = beamY
    group.add(beam)

    const hitMesh = new THREE.Mesh(markerHitGeom, markerHitMat)
    hitMesh.userData = { hotspotId: h.id }
    group.add(hitMesh)

    scene.add(group)
    hotspots.push({ data: h, hitMesh, group, baseY: h.markerY })
  }

  return hotspots
}

export function animateHotspotMarkers(
  hotspots: HotspotRuntime[],
  elapsed: number,
  bobSpeed = 2.1,
  bobAmp = 0.4,
  phaseStep = 0.9,
  spinSpeed = 1.1
) {
  for (let i = 0; i < hotspots.length; i++) {
    const h = hotspots[i]
    h.group.position.y = h.baseY + Math.sin(elapsed * bobSpeed + i * phaseStep) * bobAmp
    h.group.children[0].rotation.y = elapsed * spinSpeed + i
  }
}
