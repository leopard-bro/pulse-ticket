import type { CameraPreset, ColliderBox, SceneMetadata, ZoneLabel } from '../types'
import type { HotspotTheme } from '../shared/hotspots'

export const PALACE_META: SceneMetadata = {
  isInteriorMuseum: false,
  hotspotHintLabel: '大殿讲解',
  defaultZoneName: '太和广场'
}

export const PALACE_WORLD_BOUNDS = { minX: -78, maxX: 78, minZ: -120, maxZ: 96 }

export const PALACE_SPAWN_POINT = { x: 0, z: 6, yaw: 0, pitch: 0.06 }

export const PALACE_BRIDGE_XS = [-25, -13, 0, 13, 25]
export const PALACE_BRIDGE_WIDTHS = [4.2, 4.6, 7.0, 4.6, 4.2]

export const PALACE_ZONES: ZoneLabel[] = [
  { id: 'meridian-south', name: '午门广场', minX: -50, maxX: 50, minZ: 79, maxZ: 105 },
  { id: 'meridian-gate', name: '午门城洞', minX: -40, maxX: 40, minZ: 64, maxZ: 79 },
  { id: 'golden-water', name: '内金水桥广场', minX: -70, maxX: 70, minZ: 34, maxZ: 64 },
  { id: 'taihe-gate', name: '太和门', minX: -35, maxX: 35, minZ: 12, maxZ: 34 },
  { id: 'taihe-square', name: '太和广场', minX: -60, maxX: 60, minZ: -21, maxZ: 12 },
  { id: 'taihe-stairs', name: '太和殿丹陛御路', minX: -14, maxX: 14, minZ: -31, maxZ: -21 },
  { id: 'taihe-hall', name: '太和殿三层汉白玉月台', minX: -30, maxX: 30, minZ: -61, maxZ: -31 },
  { id: 'zhonghe-hall', name: '中和殿台基', minX: -20, maxX: 20, minZ: -86, maxZ: -61 },
  { id: 'baohe-hall', name: '保和殿台基', minX: -26, maxX: 26, minZ: -112, maxZ: -86 }
]

export const PALACE_PRESETS: CameraPreset[] = [
  { id: 'aerial-overview', label: '鸟瞰全局', position: { x: 96, y: 74, z: 88 }, target: { x: 0, y: 8, z: -20 } },
  { id: 'taihe-hero', label: '太和殿正面', position: { x: 26, y: 24, z: 2 }, target: { x: 0, y: 12, z: -46 } },
  { id: 'meridian-lookback', label: '午门回望', position: { x: -34, y: 28, z: 12 }, target: { x: 0, y: 8, z: 68 } },
  { id: 'axis-symmetry', label: '中轴俯瞰', position: { x: 0, y: 92, z: 112 }, target: { x: 0, y: 6, z: -38 } }
]

export const PALACE_TERRACE_COLLIDERS: ColliderBox[] = [
  { minX: -31, maxX: -11.3, minZ: -31.2, maxZ: -26.8, maxY: 4.8, label: '太和殿台基南西侧' },
  { minX: 11.3, maxX: 31, minZ: -31.2, maxZ: -26.8, maxY: 4.8, label: '太和殿台基南东侧' },
  { minX: -31.5, maxX: -27.2, minZ: -59.5, maxZ: -27.0, maxY: 4.8, label: '太和殿台基西侧' },
  { minX: 27.2, maxX: 31.5, minZ: -59.5, maxZ: -27.0, maxY: 4.8, label: '太和殿台基东侧' },
  { minX: -27, maxX: -8.3, minZ: -112.5, maxZ: -108.8, maxY: 4.8, label: '保和殿台基北西侧' },
  { minX: 8.3, maxX: 27, minZ: -112.5, maxZ: -108.8, maxY: 4.8, label: '保和殿台基北东侧' }
]

export const PALACE_HOTSPOT_THEME: HotspotTheme = {
  coreColor: 0xffd76a,
  emissiveColor: 0xd96b27,
  emissiveIntensity: 0.9,
  metalness: 0.75,
  ringColor: 0xfce08b,
  ringOpacity: 0.8,
  beamColor: 0xf5b942,
  beamOpacity: 0.26,
  outerRadius: 0.85,
  ringRadius: 1.35,
  beamHeight: 3.2,
  beamOffsetY: -2.2
}

export function getPalaceGroundHeight(x: number, z: number): number {
  if (z >= 38.6 && z <= 49.4) {
    for (let i = 0; i < PALACE_BRIDGE_XS.length; i++) {
      const halfW = PALACE_BRIDGE_WIDTHS[i] / 2 + 0.2
      if (Math.abs(x - PALACE_BRIDGE_XS[i]) <= halfW) {
        const t = (49.4 - z) / 10.8
        return Math.max(0, Math.sin(t * Math.PI) * 1.35) + 0.32
      }
    }
  }

  if (Math.abs(x) <= 24) {
    if (z >= 14.0 && z <= 30.0) return 1.8
    if (Math.abs(x) <= 6.2) {
      if (z > 30.0 && z <= 33.8) return 1.8 * (1 - (z - 30.0) / 3.8)
      if (z >= 10.2 && z < 14.0) return 1.8 * ((z - 10.2) / 3.8)
    }
  }

  if (Math.abs(x) <= 11.0 && z <= -21.0 && z >= -31.0) {
    const t = (-21.0 - z) / 10.0
    return Math.min(5.4, Math.max(0, t * 5.4))
  }

  if (Math.abs(x) <= 8.0 && z >= -117.5 && z <= -109.0) {
    const t = (z - -117.5) / 8.5
    return Math.min(5.4, Math.max(0, t * 5.4))
  }

  const onTaiheDeck = z <= -31.0 && z >= -59.0 && Math.abs(x) <= 27.0
  const onZhongheDeck = z <= -59.0 && z >= -85.0 && Math.abs(x) <= 16.0
  const onBaoheDeck = z <= -85.0 && z >= -109.0 && Math.abs(x) <= 23.0
  if (onTaiheDeck || onZhongheDeck || onBaoheDeck) return 5.4

  return 0
}

export function getPalaceZoneName(x: number, z: number): string {
  for (const zone of PALACE_ZONES) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone.name
    }
  }
  return '紫禁城外朝宫院'
}
