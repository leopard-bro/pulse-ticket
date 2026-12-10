import type { SceneBuilderFactory } from './types'

type SceneModuleLoader = () => Promise<SceneBuilderFactory>

/**
 * Lazy-loaded multi-spot 3D scene registry keyed by ScenicSpot.code.
 * Each scene bundle (Forbidden City / Sanxingdui) and its dedicated procedural
 * texture generators are split into independent chunks downloaded only on demand.
 */
const VIRTUAL_SCENE_LOADERS: Record<string, SceneModuleLoader> = {
  PALACE_MUSEUM: async () => (await import('./palace/ForbiddenCityScene')).createForbiddenCityScene,
  NATIONAL_MUSEUM: async () => (await import('./national/NationalMuseumScene')).createNationalMuseumScene,
  SANXINGDUI_MUSEUM: async () => (await import('./sanxingdui/SanxingduiScene')).createSanxingduiScene
}

export function hasRegisteredScene(sceneCode: string): boolean {
  return Boolean(VIRTUAL_SCENE_LOADERS[sceneCode.toUpperCase()])
}

export async function loadSceneFactory(sceneCode: string): Promise<SceneBuilderFactory | null> {
  const loader = VIRTUAL_SCENE_LOADERS[sceneCode.toUpperCase()]
  if (!loader) return null
  return loader()
}
