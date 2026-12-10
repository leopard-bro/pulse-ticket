<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { Send, Star } from 'lucide-vue-next'

const props = defineProps<{
  isAuthenticated: boolean
  submitting: boolean
}>()

const emit = defineEmits<{
  (e: 'submit', payload: { rating: number; content: string }): void
}>()

const route = useRoute()
const rating = ref(5)
const hoverRating = ref(0)
const content = ref('')

function handleSubmit() {
  const trimmed = content.value.trim()
  if (!trimmed) return
  emit('submit', { rating: rating.value, content: trimmed })
}

function reset() {
  content.value = ''
  rating.value = 5
  hoverRating.value = 0
}

defineExpose({ reset })
</script>

<template>
  <div v-if="props.isAuthenticated" class="p-4 sm:p-5 rounded-xl bg-ivory-100/80 border border-ivory-300/80 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2 text-xs font-medium text-ink-700">
        <span>观展评分：</span>
        <div class="flex items-center gap-1" @mouseleave="hoverRating = 0">
          <button
            v-for="star in 5"
            :key="star"
            type="button"
            @mouseenter="hoverRating = star"
            @click="rating = star"
            class="p-0.5 transition hover:scale-110"
            :aria-label="`${star} 星`"
          >
            <Star
              class="w-4 h-4 transition"
              :class="star <= (hoverRating || rating) ? 'fill-gilt-500 text-gilt-500' : 'text-ivory-400'"
            />
          </button>
        </div>
        <span class="text-gilt-600 font-semibold tabular-nums ml-1">{{ hoverRating || rating }}.0 分</span>
      </div>
      <span class="text-[11px] text-ink-400 tabular-nums">{{ content.length }} / 500</span>
    </div>

    <textarea
      v-model="content"
      rows="3"
      maxlength="500"
      placeholder="记录您的 3D 展馆漫游攻略、文物赏析或光影体验..."
      class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-cinnabar-600/15 focus:border-cinnabar-600/70 resize-none"
    ></textarea>

    <div class="flex justify-end">
      <button
        type="button"
        :disabled="props.submitting || !content.trim()"
        @click="handleSubmit"
        class="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-cinnabar-600 hover:bg-cinnabar-700 disabled:bg-ivory-300 disabled:text-ink-400 text-ivory-50 text-xs font-semibold shadow-sm transition"
      >
        <Send class="w-3.5 h-3.5" />
        {{ props.submitting ? '发布中...' : '发布笔记' }}
      </button>
    </div>
  </div>

  <div
    v-else
    class="p-5 rounded-xl bg-ivory-100/75 border border-ivory-300/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-ink-600"
  >
    <span>登录后即可为本场馆赞赏、发表带评分的观展笔记或参与回复交流</span>
    <RouterLink
      :to="{ name: 'login', query: { redirect: route.fullPath } }"
      class="px-4 py-2 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-ivory-50 text-xs font-semibold shrink-0 transition"
    >
      登录参与交流
    </RouterLink>
  </div>
</template>
