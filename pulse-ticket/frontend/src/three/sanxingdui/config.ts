import type { CameraPreset, SceneMetadata, ZoneLabel } from '../types'
import type { HotspotTheme } from '../shared/hotspots'

export const SANXINGDUI_META: SceneMetadata = {
  isInteriorMuseum: true,
  hotspotHintLabel: '文物讲解',
  defaultZoneName: '一号青铜神树中庭'
}

export const SANXINGDUI_WORLD_BOUNDS = { minX: -62, maxX: 62, minZ: -80, maxZ: 74 }

export const SANXINGDUI_SPAWN_POINT = { x: 0, z: 24, yaw: 0, pitch: 0.1 }

export const SANXINGDUI_ZONES: ZoneLabel[] = [
  { id: 'plaza', name: '堆列三星迎宾广场', minX: -60, maxX: 60, minZ: 40, maxZ: 78 },
  { id: 'atrium', name: '一号青铜神树中庭', minX: -15, maxX: 15, minZ: -16, maxZ: 34 },
  { id: 'west-gallery', name: '西展厅 · 青铜大立人', minX: -40, maxX: -15, minZ: -25, maxZ: 22 },
  { id: 'east-gallery', name: '东展厅 · 青铜纵目面具', minX: 15, maxX: 40, minZ: -25, maxZ: 22 },
  { id: 'treasure-dais', name: '黄金面具与金杖珍宝台', minX: -16, maxX: 16, minZ: -41, maxZ: -22 },
  { id: 'pits', name: '古蜀祭祀坑观测栈道', minX: -25, maxX: 25, minZ: -80, maxZ: -41 }
]

export const SANXINGDUI_PRESETS: CameraPreset[] = [
  { id: 'museum-aerial', label: '馆区鸟瞰', position: { x: 68, y: 58, z: 76 }, target: { x: 0, y: 5, z: -8 } },
  { id: 'sacred-tree-atrium', label: '神树中庭', position: { x: 13, y: 10.2, z: 18 }, target: { x: 0, y: 7.4, z: 0 } },
  { id: 'bronze-relics', label: '纵目与立人', position: { x: 0, y: 10.8, z: 22 }, target: { x: 0, y: 5.5, z: -14 } },
  { id: 'excavation-pits', label: '祭祀坑遗址', position: { x: 0, y: 9.2, z: -47 }, target: { x: 0, y: 0.4, z: -66 } }
]

export const SANXINGDUI_HOTSPOT_THEME: HotspotTheme = {
  coreColor: 0x62e8c8,
  emissiveColor: 0x1f9c85,
  emissiveIntensity: 0.95,
  metalness: 0.65,
  ringColor: 0xf7d57a,
  ringOpacity: 0.85,
  beamColor: 0x52d6b6,
  beamOpacity: 0.24,
  outerRadius: 0.82,
  ringRadius: 1.3,
  beamHeight: 2.8,
  beamOffsetY: -2.0
}

export function getSanxingduiGroundHeight(x: number, z: number): number {
  if (Math.abs(x) <= 13 && z <= -26 && z >= -40) return 2.4
  if (Math.abs(x) <= 7.2 && z < -22 && z > -26) {
    const t = (-22 - z) / 4.0
    return 1.2 + Math.min(1.2, Math.max(0, t * 1.2))
  }
  if (Math.abs(x) <= 40 && z <= 38 && z >= -42) return 1.2
  if (Math.abs(x) <= 7.2 && z < -42 && z >= -54) return 1.2
  if (Math.abs(x) <= 9.2 && z > 38 && z <= 44) {
    const t = (44 - z) / 6.0
    return Math.min(1.2, Math.max(0, t * 1.2))
  }
  return 0
}

export function getSanxingduiZoneName(x: number, z: number): string {
  for (const zDef of SANXINGDUI_ZONES) {
    if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
      return zDef.name
    }
  }
  return '三星堆博物馆园区'
}
