export interface DisposableLike {
  dispose: () => void
}

/**
 * Tracks Three.js geometries, materials, textures, and PBR texture sets
 * so every scene cleans up GPU resources deterministically on unmount.
 */
export class DisposableTracker {
  private readonly items: DisposableLike[] = []

  public track<T extends DisposableLike>(item: T): T {
    this.items.push(item)
    return item
  }

  public disposeAll(): void {
    for (const item of this.items) {
      item.dispose()
    }
    this.items.length = 0
  }
}
