<script setup lang="ts">
import { useRouter } from 'vue-router'
import { Loader2, ShieldAlert, Sparkles, Ticket } from 'lucide-vue-next'

defineProps<{
  phase: 'loading' | 'ready' | 'denied' | 'not-ready' | 'error'
  sceneReady: boolean
  spotId: number
  errorMessage: string
}>()

const router = useRouter()
</script>

<template>
  <!-- Smooth Pre-Rendered Curatorial Loading Curtain -->
  <Transition
    leave-active-class="transition-opacity duration-300 ease-out"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="!sceneReady && (phase === 'loading' || phase === 'ready')"
      class="absolute inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-br from-ink-950 via-[#1E1915] to-[#3B1813] px-4 text-center"
    >
      <div class="w-12 h-12 rounded-lg seal-mark text-xl mb-5 shadow-lg">境</div>
      <div class="flex items-center gap-2 text-gilt-300 text-xs tracking-[0.22em] uppercase mb-2">
        <Loader2 class="w-3.5 h-3.5 animate-spin" />
        <span>Curating 3D Exhibition</span>
      </div>
      <h1 class="font-serif text-2xl sm:text-3xl font-bold tracking-wider text-ivory-50">
        正在展开 3D 虚拟实景展馆…
      </h1>
      <p class="text-xs text-ivory-300/75 mt-2.5">
        正在预渲染 Cycles 光影贴图与文物古建模型，即将呈现完整实景
      </p>
    </div>
  </Transition>

  <!-- Ticket Required Gate (403) -->
  <div
    v-if="phase === 'denied'"
    class="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-ink-950 via-[#1E1915] to-[#3A1713] px-4"
  >
    <div class="max-w-md w-full bg-ink-900/90 backdrop-blur-xl border border-gilt-300/25 rounded-2xl p-8 text-center shadow-2xl">
      <div class="w-12 h-12 rounded-xl bg-cinnabar-600/90 text-ivory-50 mx-auto flex items-center justify-center mb-4 shadow-lg">
        <ShieldAlert class="w-6 h-6" />
      </div>
      <div class="text-[10px] tracking-[0.22em] uppercase text-gilt-300">Admission Required</div>
      <h1 class="font-serif text-2xl font-bold text-ivory-50 mt-1">需先申领本场馆数字通票</h1>
      <p class="text-sm text-ivory-200/85 mt-3 leading-relaxed">
        {{ errorMessage }}
      </p>
      <p class="text-xs text-gilt-200/75 mt-2">
        本人账号获取该场馆 3D 虚拟参观通票后，即可不限日期与时段随时步入展馆。
      </p>
      <div class="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
        <button
          type="button"
          @click="router.push(`/spots/${spotId}`)"
          class="px-5 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-ivory-50 text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow transition"
        >
          <Ticket class="w-4 h-4" />
          前往申领通票
        </button>
        <button
          type="button"
          @click="router.push('/orders')"
          class="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 border border-gilt-300/25 text-ivory-100 text-sm font-medium transition"
        >
          查看我的门票
        </button>
      </div>
    </div>
  </div>

  <!-- Scene Coming Soon (404) / Generic Error -->
  <div
    v-else-if="phase === 'not-ready' || phase === 'error'"
    class="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-ink-950 via-ink-900 to-[#231D18] px-4"
  >
    <div class="max-w-lg w-full bg-ink-900/90 backdrop-blur-xl border border-gilt-300/20 rounded-2xl p-8 text-center shadow-2xl">
      <div class="w-12 h-12 rounded-xl bg-gilt-500/15 border border-gilt-300/30 text-gilt-300 mx-auto flex items-center justify-center mb-4">
        <Sparkles class="w-6 h-6" />
      </div>
      <h1 class="font-serif text-2xl font-bold text-ivory-50">
        {{ phase === 'not-ready' ? '3D 虚拟展馆策展筹备中' : '暂无法步入 3D 展馆' }}
      </h1>
      <p class="text-sm text-ivory-200/80 mt-3">{{ errorMessage }}</p>
      <div class="mt-7 flex flex-wrap gap-2.5 justify-center">
        <button
          v-if="Number.isFinite(spotId) && spotId > 0"
          type="button"
          @click="router.push(`/spots/${spotId}`)"
          class="px-4 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-ivory-50 text-sm font-semibold transition"
        >
          返回当前场馆
        </button>
        <button
          type="button"
          @click="router.push('/spots/1')"
          class="px-4 py-2.5 rounded-xl bg-gilt-300/90 hover:bg-gilt-200 text-ink-950 text-sm font-semibold transition"
        >
          故宫 3D 中轴线
        </button>
        <button
          type="button"
          @click="router.push('/spots/4')"
          class="px-4 py-2.5 rounded-xl bg-gilt-300/90 hover:bg-gilt-200 text-ink-950 text-sm font-semibold transition"
        >
          三星堆 3D 展厅
        </button>
        <button
          type="button"
          @click="router.push('/')"
          class="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-ivory-100 text-sm font-medium transition"
        >
          返回展馆大厅
        </button>
      </div>
    </div>
  </div>
</template>
