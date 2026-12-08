<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { spotInteractionApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatDateTime } from '@/utils/datetime'
import type { SpotCommentVO } from '@/types/api'
import {
  MessageSquare,
  Star,
  ThumbsUp,
  Reply,
  Trash2,
  BadgeCheck,
  Send
} from 'lucide-vue-next'

const props = defineProps<{
  spotId: number
}>()

const emit = defineEmits<{
  (e: 'stats-changed', payload: { commentCount: number; avgRating: number | null }): void
}>()

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()
const confirm = useConfirmStore()

const sort = ref<'latest' | 'hot'>('latest')
const page = ref(1)
const size = 8
const total = ref(0)
const totalWithReplies = ref(0)
const avgRating = ref<number | null>(null)
const comments = ref<SpotCommentVO[]>([])
const loading = ref(true)

// Top-level comment composer
const rating = ref(5)
const hoverRating = ref(0)
const content = ref('')
const submitting = ref(false)

// Inline reply state
const replyingToId = ref<number | null>(null)
const replyingToUserId = ref<number | undefined>(undefined)
const replyingToNickname = ref('')
const replyContent = ref('')
const submittingReply = ref(false)

async function loadComments() {
  loading.value = true
  try {
    const res = await spotInteractionApi.listComments(props.spotId, {
      sort: sort.value,
      page: page.value,
      size
    })
    comments.value = res.records
    total.value = res.total
    totalWithReplies.value = res.totalWithReplies
    avgRating.value = res.avgRating
    emit('stats-changed', {
      commentCount: res.totalWithReplies,
      avgRating: res.avgRating
    })
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载评论失败')
  } finally {
    loading.value = false
  }
}

function switchSort(next: 'latest' | 'hot') {
  if (sort.value === next) return
  sort.value = next
  page.value = 1
  loadComments()
}

async function handleSubmitReview() {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后发表游览评价')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (!content.value.trim()) {
    toast.error('请输入游览体验或建议')
    return
  }

  submitting.value = true
  try {
    await spotInteractionApi.createComment(props.spotId, {
      parentId: 0,
      rating: rating.value,
      content: content.value.trim()
    })
    content.value = ''
    rating.value = 5
    page.value = 1
    sort.value = 'latest'
    toast.success('发表评价成功！')
    await loadComments()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '发表评价失败')
  } finally {
    submitting.value = false
  }
}

function openReplyBox(rootCommentId: number, targetUserId: number, targetNickname: string) {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后再回复评论')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  replyingToId.value = rootCommentId
  replyingToUserId.value = targetUserId
  replyingToNickname.value = targetNickname
  replyContent.value = ''
}

function closeReplyBox() {
  replyingToId.value = null
  replyingToUserId.value = undefined
  replyingToNickname.value = ''
  replyContent.value = ''
}

async function handleSubmitReply(rootCommentId: number) {
  if (!replyContent.value.trim()) {
    toast.error('回复内容不能为空')
    return
  }
  submittingReply.value = true
  try {
    await spotInteractionApi.createComment(props.spotId, {
      parentId: rootCommentId,
      replyToUserId: replyingToUserId.value,
      content: replyContent.value.trim()
    })
    closeReplyBox()
    toast.success('回复已发布')
    await loadComments()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '回复失败')
  } finally {
    submittingReply.value = false
  }
}

async function handleToggleCommentLike(item: SpotCommentVO) {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后点赞评论')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  const prevLiked = item.likedByMe
  const prevCount = item.likeCount
  item.likedByMe = !prevLiked
  item.likeCount = Math.max(0, prevCount + (item.likedByMe ? 1 : -1))
  try {
    const res = await spotInteractionApi.toggleCommentLike(props.spotId, item.id)
    item.likedByMe = res.liked
    item.likeCount = res.likeCount
  } catch (e: unknown) {
    item.likedByMe = prevLiked
    item.likeCount = prevCount
    toast.error(e instanceof Error ? e.message : '点赞操作失败')
  }
}

async function handleDelete(item: SpotCommentVO) {
  const isRoot = item.parentId === 0
  const accepted = await confirm.open({
    title: isRoot ? '删除游览评价' : '删除评论回复',
    message: isRoot ? '确定要删除这条评价及其下属回复吗？' : '确定要删除这条回复吗？',
    detail: '删除后无法恢复。',
    confirmText: '确认删除',
    tone: 'danger'
  })
  if (!accepted) return
  try {
    await spotInteractionApi.deleteComment(props.spotId, item.id)
    toast.success('评论已删除')
    await loadComments()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '删除失败')
  }
}

function formatTime(raw: string): string {
  return formatDateTime(raw, false)
}

function roleTag(role: string): string {
  if (role === 'ADMIN') return '官方运营'
  if (role === 'GATE_STAFF') return '景区工作人员'
  return ''
}

onMounted(loadComments)
</script>

<template>
  <section id="spot-comments" class="bg-white rounded-2xl border border-ivory-300 p-6 lg:p-7 shadow-sm space-y-6">
    <!-- Header & Sort -->
    <div class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-ivory-200">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-cinnabar-50 text-cinnabar-600 flex items-center justify-center">
          <MessageSquare class="w-5 h-5" />
        </div>
        <div>
          <h2 class="font-serif text-xl font-bold text-ink-900 flex items-center gap-2">
            游客口碑与评论区
            <span class="font-sans text-xs font-medium px-2.5 py-0.5 rounded-full bg-ivory-200 text-slate-600 tabular-nums">
              {{ totalWithReplies }} 条互动
            </span>
          </h2>
          <div class="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
            <span v-if="avgRating !== null" class="inline-flex items-center gap-1 text-amber-600 font-semibold tabular-nums">
              <Star class="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              {{ avgRating.toFixed(1) }} 分
            </span>
            <span v-else>暂无评分</span>
            <span>·</span>
            <span>已购票游客发表评价自动点亮认证徽章</span>
          </div>
        </div>
      </div>

      <div class="inline-flex p-1 rounded-xl bg-ivory-100 border border-ivory-200 text-xs font-medium">
        <button
          type="button"
          @click="switchSort('latest')"
          class="px-3.5 py-1.5 rounded-lg transition"
          :class="sort === 'latest' ? 'bg-white text-ink-900 shadow-sm font-semibold' : 'text-slate-600 hover:text-ink-900'"
        >
          最新点评
        </button>
        <button
          type="button"
          @click="switchSort('hot')"
          class="px-3.5 py-1.5 rounded-lg transition"
          :class="sort === 'hot' ? 'bg-white text-ink-900 shadow-sm font-semibold' : 'text-slate-600 hover:text-ink-900'"
        >
          最热口碑
        </button>
      </div>
    </div>

    <!-- Review Composer -->
    <div v-if="auth.isAuthenticated" class="p-4 rounded-2xl bg-ivory-100/80 border border-ivory-200 space-y-3">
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
                :class="
                  star <= (hoverRating || rating)
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-slate-300'
                "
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
          :disabled="submitting || !content.trim()"
          @click="handleSubmitReview"
          class="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:bg-slate-300 text-white text-xs font-semibold shadow-sm transition"
        >
          <Send class="w-3.5 h-3.5" />
          {{ submitting ? '发表中...' : '发表评价' }}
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

    <!-- Comments List -->
    <div v-if="loading" class="space-y-4">
      <div v-for="n in 2" :key="n" class="h-28 rounded-xl bg-ivory-100 animate-pulse"></div>
    </div>

    <div
      v-else-if="comments.length === 0"
      class="py-12 text-center text-sm text-slate-500 bg-ivory-50 rounded-2xl border border-dashed border-ivory-300"
    >
      还没有游客发表评价，快来抢沙发分享您的第一条游览心得吧！
    </div>

    <div v-else class="divide-y divide-ivory-200">
      <article v-for="item in comments" :key="item.id" class="py-5 first:pt-1 last:pb-1 space-y-3">
        <div class="flex items-start gap-3.5">
          <!-- Avatar -->
          <div
            class="w-10 h-10 rounded-full shrink-0 flex items-center justify-center font-serif font-bold text-sm text-white shadow-sm"
            :class="item.authorRole === 'USER' ? 'bg-ink-800' : 'bg-cinnabar-600'"
          >
            {{ item.authorNickname.slice(0, 1) }}
          </div>

          <div class="flex-1 min-w-0">
            <!-- Author meta -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-sm text-ink-900">{{ item.authorNickname }}</span>
                <span
                  v-if="roleTag(item.authorRole)"
                  class="text-[10px] px-2 py-0.5 rounded-full bg-cinnabar-50 text-cinnabar-700 border border-cinnabar-100 font-medium"
                >
                  {{ roleTag(item.authorRole) }}
                </span>
                <span
                  v-if="item.verifiedVisitor"
                  class="inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium"
                >
                  <BadgeCheck class="w-3 h-3" />
                  已购票游客
                </span>
                <div v-if="item.rating > 0" class="flex items-center gap-0.5 ml-1">
                  <Star
                    v-for="s in 5"
                    :key="s"
                    class="w-3.5 h-3.5"
                    :class="s <= item.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-200'"
                  />
                </div>
              </div>
              <span class="text-xs text-slate-400 tabular-nums">{{ formatTime(item.createdAt) }}</span>
            </div>

            <!-- Body -->
            <p class="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">
              {{ item.content }}
            </p>

            <!-- Action bar -->
            <div class="mt-3 flex items-center gap-4 text-xs text-slate-500">
              <button
                type="button"
                @click="handleToggleCommentLike(item)"
                class="inline-flex items-center gap-1.5 transition hover:text-cinnabar-600"
                :class="{ 'text-cinnabar-600 font-semibold': item.likedByMe }"
              >
                <ThumbsUp class="w-3.5 h-3.5" :class="{ 'fill-cinnabar-600': item.likedByMe }" />
                <span class="tabular-nums">{{ item.likeCount > 0 ? item.likeCount : '赞' }}</span>
              </button>

              <button
                type="button"
                @click="openReplyBox(item.id, item.userId, item.authorNickname)"
                class="inline-flex items-center gap-1 transition hover:text-ink-900"
              >
                <Reply class="w-3.5 h-3.5" />
                回复
              </button>

              <button
                v-if="item.canDelete"
                type="button"
                @click="handleDelete(item)"
                class="inline-flex items-center gap-1 text-slate-400 hover:text-red-600 transition ml-auto"
              >
                <Trash2 class="w-3.5 h-3.5" />
                删除
              </button>
            </div>

            <!-- Nested Replies -->
            <div
              v-if="item.replies && item.replies.length > 0"
              class="mt-3.5 rounded-xl bg-ivory-100/90 border border-ivory-200 p-3.5 space-y-3"
            >
              <div
                v-for="rep in item.replies"
                :key="rep.id"
                class="text-xs space-y-1 pb-2.5 last:pb-0 border-b last:border-b-0 border-ivory-200/80"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-semibold text-ink-900">{{ rep.authorNickname }}</span>
                    <span
                      v-if="roleTag(rep.authorRole)"
                      class="text-[10px] px-1.5 py-0.5 rounded bg-cinnabar-50 text-cinnabar-700 font-medium"
                    >
                      {{ roleTag(rep.authorRole) }}
                    </span>
                    <span
                      v-if="rep.verifiedVisitor"
                      class="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium"
                    >
                      <BadgeCheck class="w-2.5 h-2.5" />
                      已购票
                    </span>
                    <span v-if="rep.replyToNickname" class="text-slate-400">
                      回复 <span class="text-slate-600 font-medium">@{{ rep.replyToNickname }}</span>
                    </span>
                  </div>
                  <span class="text-[11px] text-slate-400 tabular-nums">{{ formatTime(rep.createdAt) }}</span>
                </div>
                <p class="text-slate-700 leading-relaxed whitespace-pre-line break-words">{{ rep.content }}</p>
                <div class="flex items-center gap-4 pt-0.5 text-[11px] text-slate-500">
                  <button
                    type="button"
                    @click="handleToggleCommentLike(rep)"
                    class="inline-flex items-center gap-1 hover:text-cinnabar-600 transition"
                    :class="{ 'text-cinnabar-600 font-semibold': rep.likedByMe }"
                  >
                    <ThumbsUp class="w-3 h-3" :class="{ 'fill-cinnabar-600': rep.likedByMe }" />
                    <span class="tabular-nums">{{ rep.likeCount > 0 ? rep.likeCount : '赞' }}</span>
                  </button>
                  <button
                    type="button"
                    @click="openReplyBox(item.id, rep.userId, rep.authorNickname)"
                    class="hover:text-ink-900 transition"
                  >
                    回复
                  </button>
                  <button
                    v-if="rep.canDelete"
                    type="button"
                    @click="handleDelete(rep)"
                    class="text-slate-400 hover:text-red-600 transition ml-auto"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>

            <!-- Inline Reply Composer -->
            <div v-if="replyingToId === item.id" class="mt-3 flex flex-col sm:flex-row gap-2">
              <input
                v-model="replyContent"
                maxlength="300"
                :placeholder="`回复 @${replyingToNickname}...`"
                @keyup.enter="handleSubmitReply(item.id)"
                class="flex-1 px-3.5 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-xs focus:outline-none focus:border-cinnabar-500"
              />
              <div class="flex gap-1.5 justify-end">
                <button
                  type="button"
                  @click="closeReplyBox"
                  class="px-3 py-2 rounded-xl border border-ivory-300 text-xs text-slate-600 hover:bg-ivory-100"
                >
                  取消
                </button>
                <button
                  type="button"
                  :disabled="submittingReply || !replyContent.trim()"
                  @click="handleSubmitReply(item.id)"
                  class="px-4 py-2 rounded-xl bg-ink-900 hover:bg-ink-800 disabled:bg-slate-300 text-white text-xs font-semibold"
                >
                  {{ submittingReply ? '发送中...' : '发送回复' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- Pagination -->
    <div v-if="total > size" class="flex justify-center items-center gap-3 pt-2">
      <button
        type="button"
        :disabled="page <= 1"
        @click="() => { page--; loadComments() }"
        class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white text-xs disabled:opacity-40 hover:border-cinnabar-500"
      >
        上一页
      </button>
      <span class="text-xs text-slate-500 tabular-nums">
        第 {{ page }} / {{ Math.ceil(total / size) }} 页
      </span>
      <button
        type="button"
        :disabled="page * size >= total"
        @click="() => { page++; loadComments() }"
        class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-white text-xs disabled:opacity-40 hover:border-cinnabar-500"
      >
        下一页
      </button>
    </div>
  </section>
</template>
