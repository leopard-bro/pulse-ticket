<script setup lang="ts">
import { ref, watch } from 'vue'
import { BadgeCheck, Reply, Star, ThumbsUp, Trash2 } from 'lucide-vue-next'
import { formatDateTime } from '@/utils/datetime'
import type { SpotCommentVO } from '@/types/spot'

const props = defineProps<{
  item: SpotCommentVO
  replying: boolean
  replyingToNickname: string
  submittingReply: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle-like', target: SpotCommentVO): void
  (e: 'open-reply', payload: { rootId: number; targetUserId: number; targetNickname: string }): void
  (e: 'close-reply'): void
  (e: 'submit-reply', payload: { rootId: number; content: string }): void
  (e: 'delete', target: SpotCommentVO): void
}>()

const replyText = ref('')

watch(
  () => [props.replying, props.replyingToNickname],
  () => {
    replyText.value = ''
  }
)

function roleLabel(role: string): string {
  return role === 'ADMIN' ? '馆方策展' : ''
}

function handleSendReply() {
  const trimmed = replyText.value.trim()
  if (!trimmed) return
  emit('submit-reply', { rootId: props.item.id, content: trimmed })
}
</script>

<template>
  <article class="py-5 first:pt-1 last:pb-1 space-y-3">
    <div class="flex items-start gap-3.5">
      <!-- Seal-Style Monogram Avatar -->
      <div
        class="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center font-serif font-bold text-sm shadow-sm"
        :class="
          item.authorRole === 'USER'
            ? 'bg-ivory-200 border border-ivory-300 text-ink-800'
            : 'seal-mark'
        "
      >
        {{ item.authorNickname.slice(0, 1) }}
      </div>

      <div class="flex-1 min-w-0">
        <!-- Author Meta -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold text-sm text-ink-900">{{ item.authorNickname }}</span>
            <span
              v-if="roleLabel(item.authorRole)"
              class="text-[10px] px-2 py-0.5 rounded bg-cinnabar-50 text-cinnabar-700 border border-cinnabar-200 font-medium"
            >
              {{ roleLabel(item.authorRole) }}
            </span>
            <span
              v-if="item.verifiedVisitor"
              class="inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded bg-bronze-50 text-bronze-700 border border-bronze-200 font-medium"
            >
              <BadgeCheck class="w-3 h-3" />
              持票游客
            </span>
            <div v-if="item.rating > 0" class="flex items-center gap-0.5 ml-1">
              <Star
                v-for="s in 5"
                :key="s"
                class="w-3.5 h-3.5"
                :class="s <= item.rating ? 'fill-gilt-500 text-gilt-500' : 'text-ivory-300'"
              />
            </div>
          </div>
          <span class="text-xs text-ink-400 tabular-nums">{{ formatDateTime(item.createdAt, false) }}</span>
        </div>

        <!-- Body -->
        <p class="mt-2 text-sm text-ink-700 leading-relaxed whitespace-pre-line break-words">
          {{ item.content }}
        </p>

        <!-- Action Bar -->
        <div class="mt-3 flex items-center gap-4 text-xs text-ink-500">
          <button
            type="button"
            @click="emit('toggle-like', item)"
            class="inline-flex items-center gap-1.5 transition hover:text-cinnabar-600"
            :class="{ 'text-cinnabar-600 font-semibold': item.likedByMe }"
          >
            <ThumbsUp class="w-3.5 h-3.5" :class="{ 'fill-cinnabar-600': item.likedByMe }" />
            <span class="tabular-nums">{{ item.likeCount > 0 ? item.likeCount : '赞' }}</span>
          </button>

          <button
            type="button"
            @click="emit('open-reply', { rootId: item.id, targetUserId: item.userId, targetNickname: item.authorNickname })"
            class="inline-flex items-center gap-1 transition hover:text-ink-900"
          >
            <Reply class="w-3.5 h-3.5" />
            回复
          </button>

          <button
            v-if="item.canDelete"
            type="button"
            @click="emit('delete', item)"
            class="inline-flex items-center gap-1 text-ink-400 hover:text-cinnabar-600 transition ml-auto"
          >
            <Trash2 class="w-3.5 h-3.5" />
            删除
          </button>
        </div>

        <!-- Nested Replies -->
        <div
          v-if="item.replies && item.replies.length > 0"
          class="mt-3.5 rounded-xl bg-ivory-100/80 border border-ivory-300/70 p-3.5 space-y-3"
        >
          <div
            v-for="rep in item.replies"
            :key="rep.id"
            class="text-xs space-y-1 pb-2.5 last:pb-0 border-b last:border-b-0 border-ivory-200"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-semibold text-ink-900">{{ rep.authorNickname }}</span>
                <span
                  v-if="roleLabel(rep.authorRole)"
                  class="text-[10px] px-1.5 py-0.5 rounded bg-cinnabar-50 text-cinnabar-700 border border-cinnabar-200 font-medium"
                >
                  {{ roleLabel(rep.authorRole) }}
                </span>
                <span
                  v-if="rep.verifiedVisitor"
                  class="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-bronze-50 text-bronze-700 font-medium"
                >
                  <BadgeCheck class="w-2.5 h-2.5" />
                  持票
                </span>
                <span v-if="rep.replyToNickname" class="text-ink-400">
                  回复 <span class="text-ink-700 font-medium">@{{ rep.replyToNickname }}</span>
                </span>
              </div>
              <span class="text-[11px] text-ink-400 tabular-nums">{{ formatDateTime(rep.createdAt, false) }}</span>
            </div>

            <p class="text-ink-700 leading-relaxed whitespace-pre-line break-words">{{ rep.content }}</p>

            <div class="flex items-center gap-4 pt-0.5 text-[11px] text-ink-500">
              <button
                type="button"
                @click="emit('toggle-like', rep)"
                class="inline-flex items-center gap-1 hover:text-cinnabar-600 transition"
                :class="{ 'text-cinnabar-600 font-semibold': rep.likedByMe }"
              >
                <ThumbsUp class="w-3 h-3" :class="{ 'fill-cinnabar-600': rep.likedByMe }" />
                <span class="tabular-nums">{{ rep.likeCount > 0 ? rep.likeCount : '赞' }}</span>
              </button>
              <button
                type="button"
                @click="emit('open-reply', { rootId: item.id, targetUserId: rep.userId, targetNickname: rep.authorNickname })"
                class="hover:text-ink-900 transition"
              >
                回复
              </button>
              <button
                v-if="rep.canDelete"
                type="button"
                @click="emit('delete', rep)"
                class="text-ink-400 hover:text-cinnabar-600 transition ml-auto"
              >
                删除
              </button>
            </div>
          </div>
        </div>

        <!-- Inline Reply Composer -->
        <div v-if="replying" class="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            v-model="replyText"
            maxlength="300"
            :placeholder="`回复 @${replyingToNickname}...`"
            @keyup.enter="handleSendReply"
            class="flex-1 px-3.5 py-2 rounded-lg border border-ivory-300 bg-ivory-50 text-xs text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-600/70"
          />
          <div class="flex gap-1.5 justify-end">
            <button
              type="button"
              @click="emit('close-reply')"
              class="px-3 py-2 rounded-lg border border-ivory-300 text-xs text-ink-600 hover:bg-ivory-200/60"
            >
              取消
            </button>
            <button
              type="button"
              :disabled="submittingReply || !replyText.trim()"
              @click="handleSendReply"
              class="px-4 py-2 rounded-lg bg-ink-900 hover:bg-cinnabar-600 disabled:bg-ivory-300 disabled:text-ink-400 text-ivory-50 text-xs font-semibold transition"
            >
              {{ submittingReply ? '发送中...' : '发送回复' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>
