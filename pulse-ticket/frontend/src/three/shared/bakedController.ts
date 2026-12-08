import type * as THREE from 'three'
import { loadBakedLightmapHall, type BakedHallResult, type BakedMaterialRecipe } from '../bakedLightmap'
import type { BakedLightmapController, BakedLightmapState } from '../types'

export interface BakedLightmapSession {
  controller: BakedLightmapController
  readyPromise: Promise<void>
  sync: () => void
  isActive: () => boolean
  dispose: () => void
}

/**
 * Shared Blender Cycles dual-UV baked lightmap session controller.
 * Eliminates duplicated state/listener/toggle/disposal boilerplate across scenes.
 */
export function createBakedLightmapSession(opts: {
  label: string
  glbUrl: string
  lightMapUrl: string
  initialIntensity: number
  materialMap: Record<string, BakedMaterialRecipe>
  mountTarget: THREE.Object3D
  proceduralShell: THREE.Object3D
  logTag: string
  getEffectiveIntensity?: (baseIntensity: number) => number
  onSyncActiveLighting?: (active: boolean) => void
  onReapplyLighting?: () => void
}): BakedLightmapSession {
  let bakedHall: BakedHallResult | null = null
  let disposed = false

  const state: BakedLightmapState = {
    supported: true,
    ready: false,
    enabled: true,
    intensity: opts.initialIntensity,
    label: opts.label
  }
  const listeners = new Set<(snap: BakedLightmapState) => void>()

  const emit = () => {
    const snap = { ...state }
    for (const fn of listeners) fn(snap)
  }

  const effectiveIntensity = () =>
    opts.getEffectiveIntensity ? opts.getEffectiveIntensity(state.intensity) : state.intensity

  const isActive = () => Boolean(bakedHall && state.enabled)

  const sync = () => {
    const active = isActive()
    if (bakedHall) {
      bakedHall.group.visible = active
      bakedHall.setLightMapIntensity(effectiveIntensity())
    }
    opts.proceduralShell.visible = !active
    opts.onSyncActiveLighting?.(active)
  }

  const controller: BakedLightmapController = {
    getState: () => ({ ...state }),
    onChange: (listener) => {
      listeners.add(listener)
      listener({ ...state })
      return () => {
        listeners.delete(listener)
      }
    },
    setEnabled: (enabled) => {
      state.enabled = enabled
      opts.onReapplyLighting?.()
      sync()
      emit()
    },
    setIntensity: (intensity) => {
      state.intensity = intensity
      bakedHall?.setLightMapIntensity(effectiveIntensity())
      emit()
    }
  }

  const readyPromise = loadBakedLightmapHall({
    glbUrl: opts.glbUrl,
    lightMapUrl: opts.lightMapUrl,
    initialIntensity: effectiveIntensity(),
    materialMap: opts.materialMap
  })
    .then((res) => {
      if (disposed) {
        res.dispose()
        return
      }
      bakedHall = res
      opts.mountTarget.add(res.group)
      state.ready = true
      sync()
      emit()
    })
    .catch((err) => {
      console.warn(`[${opts.logTag}] Baked Cycles hall unavailable, using procedural fallback:`, err)
      state.ready = false
      state.enabled = false
      emit()
    })

  const dispose = () => {
    disposed = true
    listeners.clear()
    bakedHall?.dispose()
    bakedHall = null
  }

  return {
    controller,
    readyPromise,
    sync,
    isActive,
    dispose
  }
}
