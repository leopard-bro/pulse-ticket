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
  <div v-if="props.isAuthenticated" class="p-4 rounded-2xl bg-ivory-100/80 border border-ivory-200 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2 text-xs font-medium text-slate-700">
        <span>游览打分：</span>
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
              class="w-5 h-5 transition"
              :class="star <= (hoverRating || rating) ? 'fill-amber-400 text-amber-500' : 'text-slate-300'"
            />
          </button>
        </div>
        <span class="text-amber-700 font-semibold tabular-nums ml-1">{{ hoverRating || rating }}.0 分</span>
      </div>
      <span class="text-[11px] text-slate-400 tabular-nums">{{ content.length }} / 500</span>
    </div>

    <textarea
      v-model="content"
      rows="3"
      maxlength="500"
      placeholder="分享您的 3D 展馆漫游攻略、必看文物或线上参观体验..."
      class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-white text-sm text-ink-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cinnabar-500/25 focus:border-cinnabar-500 resize-none"
    ></textarea>

    <div class="flex justify-end">
      <button
        type="button"
        :disabled="props.submitting || !content.trim()"
        @click="handleSubmit"
        class="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:bg-slate-300 text-white text-xs font-semibold shadow-sm transition"
      >
        <Send class="w-3.5 h-3.5" />
        {{ props.submitting ? '发表中...' : '发表评价' }}
      </button>
    </div>
  </div>

  <div
    v-else
    class="p-5 rounded-2xl bg-ivory-100 border border-ivory-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-slate-600"
  >
    <span>登录后即可为本景点点赞、发表带星级评分的游览点评或参与回复互动</span>
    <RouterLink
      :to="{ name: 'login', query: { redirect: route.fullPath } }"
      class="px-4 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-xs font-semibold shrink-0 transition"
    >
      立即登录参与互动
    </RouterLink>
  </div>
</template>
