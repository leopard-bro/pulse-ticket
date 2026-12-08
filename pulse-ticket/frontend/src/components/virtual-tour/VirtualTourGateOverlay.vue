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
  <!-- Smooth Pre-Rendered Loading Curtain -->
  <Transition
    leave-active-class="transition-opacity duration-300 ease-out"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="!sceneReady && (phase === 'loading' || phase === 'ready')"
      class="absolute inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-br from-ink-900 via-[#1b2235] to-cinnabar-700/90 px-4 text-center"
    >
      <Loader2 class="w-10 h-10 text-amber-300 animate-spin mb-4" />
      <h1 class="font-serif text-2xl font-bold tracking-wide text-amber-100">正在构建 3D 虚拟实景展馆…</h1>
      <p class="text-xs text-slate-300 mt-2">正在加载 Cycles 烘焙光影与高精文物建筑模型</p>
    </div>
  </Transition>

  <!-- Ticket Required Gate (403) -->
  <div
    v-if="phase === 'denied'"
    class="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-ink-900 via-[#1a2234] to-[#3a1818] px-4"
  >
    <div class="max-w-md w-full bg-white/10 backdrop-blur-xl border border-amber-200/25 rounded-3xl p-8 text-center shadow-2xl">
      <div class="w-14 h-14 rounded-2xl bg-cinnabar-600/90 text-amber-100 mx-auto flex items-center justify-center mb-4 shadow-lg">
        <ShieldAlert class="w-7 h-7" />
      </div>
      <h1 class="font-serif text-2xl font-bold text-amber-100">需先获取本景点 3D 参观票</h1>
      <p class="text-sm text-slate-200/90 mt-3 leading-relaxed">
        {{ errorMessage }}
      </p>
      <p class="text-xs text-amber-200/75 mt-2">
        使用当前登录账号获取该景区 3D 虚拟参观通票后，即可不限时段随时畅游。
      </p>
      <div class="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
        <button
          type="button"
          @click="router.push(`/spots/${spotId}`)"
          class="px-5 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow"
        >
          <Ticket class="w-4 h-4" />
          前往抢票预约
        </button>
        <button
          type="button"
          @click="router.push('/orders')"
          class="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-medium"
        >
          查看我的门票
        </button>
      </div>
    </div>
  </div>

  <!-- Scene Coming Soon (404) / Generic Error -->
  <div
    v-else-if="phase === 'not-ready' || phase === 'error'"
    class="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-ink-900 via-ink-800 to-slate-900 px-4"
  >
    <div class="max-w-lg w-full bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center shadow-2xl">
      <div class="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-300 mx-auto flex items-center justify-center mb-4">
        <Sparkles class="w-7 h-7" />
      </div>
      <h1 class="font-serif text-2xl font-bold text-white">
        {{ phase === 'not-ready' ? '3D 虚拟建模场景筹备中' : '无法进入 3D 场景' }}
      </h1>
      <p class="text-sm text-slate-300 mt-3">{{ errorMessage }}</p>
      <div class="mt-7 flex flex-wrap gap-2.5 justify-center">
        <button
          v-if="Number.isFinite(spotId) && spotId > 0"
          type="button"
          @click="router.push(`/spots/${spotId}`)"
          class="px-4 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-sm font-semibold transition"
        >
          返回当前景区详情
        </button>
        <button
          type="button"
          @click="router.push('/spots/1')"
          class="px-4 py-2.5 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-ink-900 text-sm font-semibold transition"
        >
          体验故宫 3D 漫游
        </button>
        <button
          type="button"
          @click="router.push('/spots/4')"
          class="px-4 py-2.5 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-ink-900 text-sm font-semibold transition"
        >
          体验三星堆 3D 漫游
        </button>
        <button
          type="button"
          @click="router.push('/')"
          class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-medium transition"
        >
          返回景区大厅
        </button>
      </div>
    </div>
  </div>
</template>
