import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.resolve(__dirname, '..', 'public')
const manifestPath = path.join(publicDir, 'models', 'manifest.json')

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
let enabledCount = 0
let totalSlots = 0

for (const [sceneCode, slots] of Object.entries(manifest.scenes ?? {})) {
  for (const [slotId, entry] of Object.entries(slots)) {
    totalSlots++
    const relPath = entry.url.replace(/^\/+/, '')
    const absPath = path.join(publicDir, relPath)
    const exists = fs.existsSync(absPath)
    entry.enabled = exists
    if (exists) {
      enabledCount++
      const sizeKb = (fs.statSync(absPath).size / 1024).toFixed(1)
      console.log(`[ENABLED]  ${sceneCode}/${slotId} -> ${entry.url} (${sizeKb} KB)`)
    } else {
      console.log(`[FALLBACK] ${sceneCode}/${slotId} (missing ${entry.url})`)
    }
  }
}

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8')
console.log(`\nSynced manifest.json: ${enabledCount}/${totalSlots} GLB slots active.`)
