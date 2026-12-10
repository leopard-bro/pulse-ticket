import type { SpotDetailVO } from '@/types/spot'

export interface SpotCuratorialMeta {
  /** Exhibition plate number shown in curatorial captions */
  plateNo: string
  /** Single-character Chinese seal mark */
  sealChar: string
  /** Short poetic/archival subtitle */
  eraTag: string
  /** Curated local 3D render cover (takes precedence when 3D scene exists) */
  localCover?: string
  /** Secondary exhibition still for Hero/detail gallery */
  secondaryCover?: string
  /** Editorial fallback background tone when remote image is unavailable */
  fallbackGradient: string
  /** Short 3D highlight label */
  highlightLabel: string
}

const CURATORIAL_BY_CODE: Record<string, SpotCuratorialMeta> = {
  PALACE_MUSEUM: {
    plateNo: 'NO. 01',
    sealChar: '宫',
    eraTag: '明清皇家宫殿 · 午门至保和殿中轴线',
    localCover: '/covers/palace-3d.jpg',
    fallbackGradient: 'from-[#2A1C19] via-[#3A221D] to-[#7F2218]',
    highlightLabel: 'Cycles 2K 烘焙 · 8 组古建与仪仗'
  },
  NATIONAL_MUSEUM: {
    plateNo: 'NO. 02',
    sealChar: '国',
    eraTag: '中华五千年通史 · 礼乐文明殿堂',
    localCover: '/covers/national-3d.jpg',
    fallbackGradient: 'from-[#1F1C18] via-[#2F2A24] to-[#57493A]',
    highlightLabel: 'Blender 精雕 · 7 组国宝与巨柱门廊'
  },
  NANJING_MUSEUM: {
    plateNo: 'NO. 03',
    sealChar: '宁',
    eraTag: '金陵博物 · 一院六馆江南文脉',
    fallbackGradient: 'from-[#1B2523] via-[#233631] to-[#2C6B5B]',
    highlightLabel: '限量收藏通票 · 3D 展馆筹备中'
  },
  SANXINGDUI_MUSEUM: {
    plateNo: 'NO. 04',
    sealChar: '蜀',
    eraTag: '古蜀青铜文明 · 神树纵目与黄金权杖',
    localCover: '/covers/sanxingdui-relics.jpg',
    secondaryCover: '/covers/sanxingdui-3d.jpg',
    fallbackGradient: 'from-[#141D1D] via-[#1C2D2B] to-[#225548]',
    highlightLabel: 'Cycles 2K 烘焙 · 9 组核心国宝与新馆'
  }
}

export function getSpotCuratorialMeta(
  spot: Pick<SpotDetailVO, 'code' | 'name' | 'id' | 'virtualTourEnabled'>
): SpotCuratorialMeta {
  const key = (spot.code || '').toUpperCase()
  const matched = CURATORIAL_BY_CODE[key]
  if (matched) return matched
  const plateNo = `NO. ${String(spot.id).padStart(2, '0')}`
  return {
    plateNo,
    sealChar: spot.name?.slice(0, 1) || '博',
    eraTag: '数字文博特展 · 线上沉浸参观',
    fallbackGradient: 'from-[#1A1714] via-[#2A2621] to-[#7F2218]',
    highlightLabel: spot.virtualTourEnabled ? '支持 Web3D 沉浸漫游' : '数字纪念通票'
  }
}

/**
 * Resolves the best display cover image for a spot:
 * - For spots with our handcrafted local 3D renders, always prefer the local render
 *   so the visual matches the real 3D exhibition and works offline without broken external links.
 * - Otherwise use the backend coverUrl.
 */
export function resolveSpotCover(
  spot: Pick<SpotDetailVO, 'code' | 'name' | 'id' | 'coverUrl' | 'virtualTourEnabled'>,
  remoteBroken = false
): string | null {
  const meta = getSpotCuratorialMeta(spot)
  if (meta.localCover) return meta.localCover
  if (!remoteBroken && spot.coverUrl) return spot.coverUrl
  return null
}
