import type { CameraPreset, SceneMetadata, ZoneLabel } from '../types'
import type { HotspotTheme } from '../shared/hotspots'

export const NATIONAL_META: SceneMetadata = {
  isInteriorMuseum: true,
  hotspotHintLabel: '国宝讲解',
  defaultZoneName: '中央大厅 · 后母戊鼎'
}

export const NATIONAL_WORLD_BOUNDS = { minX: -56, maxX: 56, minZ: -44, maxZ: 74 }

export const NATIONAL_SPAWN_POINT = { x: 0, z: 24, yaw: 0, pitch: 0.08 }

export const NATIONAL_ZONES: ZoneLabel[] = [
  { id: 'plaza', name: '长安街迎宾广场', minX: -58, maxX: 58, minZ: 40, maxZ: 76 },
  { id: 'colonnade', name: '国家博物馆巨柱门廊', minX: -44, maxX: 44, minZ: 30, maxZ: 40 },
  { id: 'central-atrium', name: '中央大厅 · 后母戊鼎', minX: -15, maxX: 15, minZ: -18, maxZ: 30 },
  { id: 'west-bronze', name: '西展区 · 四羊方尊', minX: -42, maxX: -15, minZ: -24, maxZ: 24 },
  { id: 'east-pottery', name: '东展区 · 击鼓说唱俑', minX: 15, maxX: 42, minZ: -24, maxZ: 24 },
  { id: 'north-treasures', name: '古代中国珍宝高台', minX: -20, maxX: 20, minZ: -42, maxZ: -20 }
]

export const NATIONAL_PRESETS: CameraPreset[] = [
  { id: 'nmc-aerial', label: '殿堂鸟瞰', position: { x: 64, y: 54, z: 76 }, target: { x: 0, y: 7, z: -2 } },
  { id: 'ding-atrium', label: '后母戊鼎中庭', position: { x: 14, y: 9.8, z: 20 }, target: { x: 0, y: 4.8, z: 0 } },
  { id: 'bronze-and-clay', label: '青铜与陶塑', position: { x: 0, y: 12.6, z: 30 }, target: { x: 0, y: 4.5, z: -6 } },
  { id: 'north-treasures-view', label: '凤冠与远古珍宝', position: { x: 0, y: 9.6, z: -14 }, target: { x: 0, y: 5.0, z: -32 } }
]

export const NATIONAL_HOTSPOT_THEME: HotspotTheme = {
  coreColor: 0xf6c95b,
  emissiveColor: 0xb93824,
  emissiveIntensity: 0.92,
  metalness: 0.78,
  ringColor: 0xfde293,
  ringOpacity: 0.85,
  beamColor: 0xe8a838,
  beamOpacity: 0.22,
  outerRadius: 0.82,
  ringRadius: 1.32,
  beamHeight: 2.8,
  beamOffsetY: -2.0
}

export function getNationalGroundHeight(x: number, z: number): number {
  // North Ancient China Treasure Dais (y = 2.6m)
  if (Math.abs(x) <= 14.5 && z <= -25.0 && z >= -39.5) return 2.6
  // North Dais marble stairs (z = -20.5 -> -25.0)
  if (Math.abs(x) <= 8.0 && z < -20.5 && z > -25.0) {
    const t = (-20.5 - z) / 4.5
    return 1.4 + Math.min(1.2, Math.max(0, t * 1.2))
  }
  // Main Grand Atrium & Galleries floor (y = 1.4m)
  if (Math.abs(x) <= 42 && z <= 38.5 && z >= -42.5) return 1.4
  // Grand Entrance Granite Steps (z = 45.0 -> 38.5)
  if (Math.abs(x) <= 14.0 && z > 38.5 && z <= 45.0) {
    const t = (45.0 - z) / 6.5
    return Math.min(1.4, Math.max(0, t * 1.4))
  }
  return 0
}

export function getNationalZoneName(x: number, z: number): string {
  for (const zDef of NATIONAL_ZONES) {
    if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
      return zDef.name
    }
  }
  return '中国国家博物馆广场'
}
