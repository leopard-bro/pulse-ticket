<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowLeft, Compass } from 'lucide-vue-next'

const router = useRouter()

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
    <div class="xuan-card rounded-2xl max-w-lg mx-auto p-10 sm:p-12 text-center space-y-4 animate-fade-up">
      <div class="w-14 h-14 rounded-lg seal-outline mx-auto text-2xl">阙</div>
      <div class="editorial-kicker pt-1">404 · Page Not Found</div>
      <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900 tracking-wide">
        未寻得此间展厅
      </h1>
      <p class="text-sm text-ink-500 leading-relaxed">
        您访问的路径可能已迁移或暂未开放，请返回展馆大厅继续探索数字文博特展。
      </p>
      <div class="pt-4 flex flex-wrap items-center justify-center gap-3">
        <RouterLink
          to="/"
          class="px-5 py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-ivory-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
        >
          <Compass class="w-4 h-4" />
          返回展馆大厅
        </RouterLink>
        <button
          type="button"
          @click="goBack"
          class="px-5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-ink-700 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition"
        >
          <ArrowLeft class="w-4 h-4" />
          返回上一页
        </button>
      </div>
    </div>
  </div>
</template>
