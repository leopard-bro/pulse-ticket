import type { SceneBuilderFactory } from './types'
import { createForbiddenCityScene } from './palace/ForbiddenCityScene'
import { createSanxingduiScene } from './sanxingdui/SanxingduiScene'

/**
 * Multi-spot 3D scene registry keyed by ScenicSpot.code.
 * Adding future 3D virtual spots (e.g., NATIONAL_MUSEUM, NANJING_MUSEUM)
 * only requires implementing a SceneBuilderFactory and registering it here.
 */
export const VIRTUAL_SCENE_REGISTRY: Record<string, SceneBuilderFactory> = {
  PALACE_MUSEUM: createForbiddenCityScene,
  SANXINGDUI_MUSEUM: createSanxingduiScene
}

export function getSceneFactory(sceneCode: string): SceneBuilderFactory | null {
  return VIRTUAL_SCENE_REGISTRY[sceneCode.toUpperCase()] ?? null
}
