<script setup lang="ts">
import { ref } from 'vue'
import type { BakedLightmapState, ModelSlotSnapshot, ModelSlotTransform } from '@/three/types'
import { useToastStore } from '@/stores/toast'
import { Box, Check, ChevronDown, ChevronUp, Code2, Copy, Image, Layers, Loader2, RotateCcw, Sliders, Upload, X } from 'lucide-vue-next'

const props = defineProps<{
  spotName: string
  slots: ModelSlotSnapshot[]
  bakedLightmap?: BakedLightmapState | null
  isAdmin?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'load-file', payload: { slotId: string; file: File }): void
  (e: 'load-hdri', file: File): void
  (e: 'update-transform', payload: { slotId: string; patch: Partial<ModelSlotTransform> }): void
  (e: 'reset-slot', slotId: string): void
  (e: 'toggle-baked', enabled: boolean): void
  (e: 'update-baked-intensity', intensity: number): void
}>()

const toast = useToastStore()
const activeFileSlotId = ref<string | null>(null)
const glbInputRef = ref<HTMLInputElement | null>(null)
const hdrInputRef = ref<HTMLInputElement | null>(null)
const copiedSlotId = ref<string | null>(null)
const showDevOptions = ref(Boolean(props.isAdmin))

function triggerGlbPicker(slotId: string) {
  activeFileSlotId.value = slotId
  if (glbInputRef.value) {
    glbInputRef.value.value = ''
    glbInputRef.value.click()
  }
}

function handleGlbFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !activeFileSlotId.value) return
  emit('load-file', { slotId: activeFileSlotId.value, file })
}

function triggerHdriPicker() {
  if (hdrInputRef.value) {
    hdrInputRef.value.value = ''
    hdrInputRef.value.click()
  }
}

function handleHdriFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  emit('load-hdri', file)
}

async function copyPrompt(slot: ModelSlotSnapshot) {
  try {
    await navigator.clipboard.writeText(slot.spec.promptHint)
    copiedSlotId.value = slot.spec.id
    toast.success(`已复制「${slot.spec.label}」AI 3D 提示词，可直接用于混元3D / Tripo / Meshy`)
    window.setTimeout(() => {
      if (copiedSlotId.value === slot.spec.id) copiedSlotId.value = null
    }, 1800)
  } catch {
    toast.error('剪贴板写入失败，请手动复制')
  }
}

async function copyManifestJson(slot: ModelSlotSnapshot) {
  const snippet = JSON.stringify(
    {
      [slot.spec.id]: {
        url: slot.spec.defaultPath,
        enabled: true,
        label: slot.spec.label,
        scaleMultiplier: Number(slot.transform.scaleMultiplier.toFixed(2)),
        rotationDeg: Math.round(slot.transform.rotationDeg),
        offsetY: Number(slot.transform.offsetY.toFixed(2))
      }
    },
    null,
    2
  )
  try {
    await navigator.clipboard.writeText(snippet)
    toast.success('已复制 manifest.json 槽位参数，可直接粘贴保存')
  } catch {
    toast.error('复制失败')
  }
}

function categoryLabel(cat: ModelSlotSnapshot['spec']['category']): string {
  if (cat === 'relic') return '核心文物'
  if (cat === 'landmark') return '标志建筑'
  return '场景雕塑'
}
</script>

<template>
  <div
    class="fixed top-28 xl:top-16 right-3 z-30 w-[332px] sm:w-[372px] max-h-[calc(100vh-8rem)] xl:max-h-[calc(100vh-5rem)] flex flex-col bg-slate-950/95 backdrop-blur-xl border border-amber-200/35 rounded-2xl shadow-2xl overflow-hidden"
  >
    <!-- Hidden Native File Inputs -->
    <input
      ref="glbInputRef"
      type="file"
      accept=".glb,.gltf"
      class="hidden"
      @change="handleGlbFileChange"
    />
    <input
      ref="hdrInputRef"
      type="file"
      accept=".hdr"
      class="hidden"
      @change="handleHdriFileChange"
    />

    <!-- Header -->
    <div class="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-white/[0.03]">
      <div class="flex items-center gap-2 min-w-0">
        <div class="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-300/30 flex items-center justify-center shrink-0">
          <Box class="w-4 h-4 text-amber-300" />
        </div>
        <div class="min-w-0">
          <h3 class="font-serif text-sm font-bold text-amber-100 truncate">{{ props.spotName }} · 高精模型工坊</h3>
          <p class="text-[10px] text-slate-400">支持导入本地 .glb 模型实时替换展品并微调比例与朝向</p>
        </div>
      </div>
      <button
        type="button"
        @click="emit('close')"
        class="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
      >
        <X class="w-4 h-4" />
      </button>
    </div>

    <!-- Blender Cycles GI Baked Lightmap Control Card -->
    <div
      v-if="props.bakedLightmap?.supported"
      class="px-4 py-3 border-b border-white/10 bg-amber-950/35 space-y-2"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0">
          <Layers class="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <div class="min-w-0">
            <div class="text-[11px] font-bold text-amber-100 truncate">{{ props.bakedLightmap.label }}</div>
            <div class="text-[10px] text-slate-400">
              {{ props.bakedLightmap.ready ? 'UV1 平铺 PBR + UV2 Cycles 离线 GI 贴图' : '正在流式加载双 UV Draco 烘焙展厅…' }}
            </div>
          </div>
        </div>
        <button
          v-if="props.bakedLightmap.ready"
          type="button"
          @click="emit('toggle-baked', !props.bakedLightmap.enabled)"
          class="px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition whitespace-nowrap shrink-0"
          :class="
            props.bakedLightmap.enabled
              ? 'bg-amber-400 text-ink-900 border-amber-300'
              : 'bg-white/10 text-slate-300 border-white/15 hover:bg-white/20'
          "
        >
          {{ props.bakedLightmap.enabled ? '烘焙已开 · 点此对比' : '已切实时 · 恢复烘焙' }}
        </button>
      </div>
      <label v-if="props.bakedLightmap.ready && props.bakedLightmap.enabled" class="block text-[10px] text-slate-300">
        <div class="flex justify-between mb-0.5">
          <span>Cycles GI 烘焙光照强度</span>
          <span class="font-mono text-amber-200">{{ props.bakedLightmap.intensity.toFixed(2) }}</span>
        </div>
        <input
          type="range"
          min="0.6"
          max="4.2"
          step="0.1"
          :value="props.bakedLightmap.intensity"
          @input="emit('update-baked-intensity', Number(($event.target as HTMLInputElement).value))"
          class="w-full accent-amber-400 h-1.5"
        />
      </label>
    </div>

    <!-- HDRI Quick Bar -->
    <div class="px-4 py-2.5 border-b border-white/10 bg-emerald-950/30 flex items-center justify-between gap-2">
      <div class="text-[11px] text-slate-300 leading-snug">
        <span class="text-emerald-300 font-semibold">IBL 环境反射已开启</span>
        <span class="block text-[10px] text-slate-400">可导入 Poly Haven 的 .hdr 实时替换反射环境</span>
      </div>
      <button
        type="button"
        @click="triggerHdriPicker"
        class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-medium text-amber-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
      >
        <Image class="w-3.5 h-3.5 text-amber-300" />
        导入 .hdr
      </button>
    </div>

    <!-- Slots List -->
    <div class="flex-1 overflow-y-auto p-3 space-y-2.5">
      <div
        v-for="slot in props.slots"
        :key="slot.spec.id"
        class="rounded-xl border p-3 transition"
        :class="
          slot.status === 'glb'
            ? 'bg-emerald-950/35 border-emerald-400/35'
            : 'bg-white/[0.04] border-white/10 hover:border-amber-200/25'
        "
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs font-bold text-amber-50">{{ slot.spec.label }}</span>
              <span class="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-slate-300">
                {{ categoryLabel(slot.spec.category) }}
              </span>
            </div>
            <div class="text-[10px] text-slate-400 mt-1 leading-relaxed">
              建议来源：{{ slot.spec.recommendedSource }}
            </div>
          </div>

          <span
            v-if="slot.status === 'glb'"
            class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-semibold text-emerald-200 whitespace-nowrap shrink-0"
          >
            高精 GLB
          </span>
          <span
            v-else-if="slot.status === 'loading'"
            class="px-2 py-0.5 rounded-full bg-amber-500/20 text-[10px] text-amber-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Loader2 class="w-3 h-3 animate-spin" />
            解析中
          </span>
          <span
            v-else
            class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-slate-300 whitespace-nowrap shrink-0"
          >
            内置 PBR
          </span>
        </div>

        <div v-if="slot.status === 'error' && slot.errorMessage" class="mt-2 text-[10px] text-rose-300 bg-rose-950/50 rounded-lg px-2 py-1">
          {{ slot.errorMessage }}
        </div>

        <div v-if="slot.status === 'glb'" class="mt-1.5 text-[10px] text-emerald-200/90 truncate">
          当前文件：{{ slot.sourceLabel }}
        </div>

        <!-- Primary Actions -->
        <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            @click="triggerGlbPicker(slot.spec.id)"
            class="px-2.5 py-1.5 rounded-lg bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow transition"
          >
            <Upload class="w-3 h-3" />
            {{ slot.status === 'glb' ? '替换 .glb' : '导入本地 .glb' }}
          </button>

          <button
            type="button"
            @click="copyPrompt(slot)"
            class="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-100 text-[11px] inline-flex items-center gap-1 transition"
            title="复制适用于混元3D / Tripo / Meshy 的英文提示词"
          >
            <Check v-if="copiedSlotId === slot.spec.id" class="w-3 h-3 text-emerald-300" />
            <Copy v-else class="w-3 h-3 text-amber-300" />
            复制 AI 提示词
          </button>

          <button
            v-if="slot.status === 'glb'"
            type="button"
            @click="emit('reset-slot', slot.spec.id)"
            class="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 text-[11px] inline-flex items-center gap-1 transition"
            title="恢复内置精修模型"
          >
            <RotateCcw class="w-3 h-3" />
            恢复
          </button>
        </div>

        <!-- Live Transform Fine-Tuning Sliders when GLB is Active -->
        <div
          v-if="slot.status === 'glb'"
          class="mt-3 pt-2.5 border-t border-white/10 space-y-2 text-[10px] text-slate-300"
        >
          <div class="flex items-center justify-between text-amber-200/90 font-medium">
            <span class="inline-flex items-center gap-1">
              <Sliders class="w-3 h-3" />
              实时对齐微调
            </span>
            <button
              v-if="showDevOptions"
              type="button"
              @click="copyManifestJson(slot)"
              class="text-[10px] text-emerald-300 hover:underline"
            >
              复制 manifest 参数
            </button>
          </div>

          <label class="block">
            <div class="flex justify-between mb-0.5">
              <span>缩放倍率</span>
              <span class="font-mono text-amber-200">{{ slot.transform.scaleMultiplier.toFixed(2) }}x</span>
            </div>
            <input
              type="range"
              min="0.3"
              max="2.2"
              step="0.05"
              :value="slot.transform.scaleMultiplier"
              @input="emit('update-transform', { slotId: slot.spec.id, patch: { scaleMultiplier: Number(($event.target as HTMLInputElement).value) } })"
              class="w-full accent-amber-400 h-1.5"
            />
          </label>

          <label class="block">
            <div class="flex justify-between mb-0.5">
              <span>水平旋转</span>
              <span class="font-mono text-amber-200">{{ Math.round(slot.transform.rotationDeg) }}°</span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              step="5"
              :value="slot.transform.rotationDeg"
              @input="emit('update-transform', { slotId: slot.spec.id, patch: { rotationDeg: Number(($event.target as HTMLInputElement).value) } })"
              class="w-full accent-amber-400 h-1.5"
            />
          </label>

          <label class="block">
            <div class="flex justify-between mb-0.5">
              <span>垂直高度偏移</span>
              <span class="font-mono text-amber-200">{{ slot.transform.offsetY >= 0 ? '+' : '' }}{{ slot.transform.offsetY.toFixed(2) }}m</span>
            </div>
            <input
              type="range"
              min="-2"
              max="3"
              step="0.05"
              :value="slot.transform.offsetY"
              @input="emit('update-transform', { slotId: slot.spec.id, patch: { offsetY: Number(($event.target as HTMLInputElement).value) } })"
              class="w-full accent-amber-400 h-1.5"
            />
          </label>
        </div>
      </div>
    </div>

    <!-- Collapsible Developer Mode Footer (hidden by default for regular tourists) -->
    <div class="border-t border-white/10 bg-black/30">
      <button
        type="button"
        @click="showDevOptions = !showDevOptions"
        class="w-full px-4 py-2 flex items-center justify-between text-[11px] text-slate-400 hover:text-amber-200 transition"
      >
        <span class="inline-flex items-center gap-1.5">
          <Code2 class="w-3.5 h-3.5" />
          开发者高级选项
        </span>
        <ChevronUp v-if="showDevOptions" class="w-3.5 h-3.5" />
        <ChevronDown v-else class="w-3.5 h-3.5" />
      </button>
      <div
        v-if="showDevOptions"
        class="px-4 pb-2.5 text-[10px] text-slate-400 leading-relaxed border-t border-white/5 pt-2"
      >
        持久化接入：将 <code class="text-amber-200/90">.glb</code> 放入 <code class="text-amber-200/90">frontend/public/models/</code> 并运行 <code class="text-emerald-300">npm run models:sync</code> 即可自动启用，或在上方展开槽位复制 manifest 参数。
      </div>
    </div>
  </div>
</template>
