<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessageSquare, Star } from 'lucide-vue-next'
import { getErrorMessage, spotInteractionApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import type { SpotCommentVO } from '@/types/spot'
import SpotReviewComposer from './SpotReviewComposer.vue'
import SpotCommentItem from './SpotCommentItem.vue'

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

const composerRef = ref<InstanceType<typeof SpotReviewComposer> | null>(null)
const sort = ref<'latest' | 'hot'>('latest')
const page = ref(1)
const size = 8
const total = ref(0)
const totalWithReplies = ref(0)
const avgRating = ref<number | null>(null)
const comments = ref<SpotCommentVO[]>([])
const loading = ref(true)
const submitting = ref(false)

const replyingToId = ref<number | null>(null)
const replyingToUserId = ref<number | undefined>(undefined)
const replyingToNickname = ref('')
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
    toast.error(getErrorMessage(e, '加载观展笔记失败'))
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

async function handleSubmitReview(payload: { rating: number; content: string }) {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后发表观展笔记')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }

  submitting.value = true
  try {
    await spotInteractionApi.createComment(props.spotId, {
      parentId: 0,
      rating: payload.rating,
      content: payload.content
    })
    composerRef.value?.reset()
    page.value = 1
    sort.value = 'latest'
    toast.success('观展笔记已发布')
    await loadComments()
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '发表失败'))
  } finally {
    submitting.value = false
  }
}

function openReplyBox(payload: { rootId: number; targetUserId: number; targetNickname: string }) {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后再回复')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  replyingToId.value = payload.rootId
  replyingToUserId.value = payload.targetUserId
  replyingToNickname.value = payload.targetNickname
}

function closeReplyBox() {
  replyingToId.value = null
  replyingToUserId.value = undefined
  replyingToNickname.value = ''
}

async function handleSubmitReply(payload: { rootId: number; content: string }) {
  submittingReply.value = true
  try {
    await spotInteractionApi.createComment(props.spotId, {
      parentId: payload.rootId,
      replyToUserId: replyingToUserId.value,
      content: payload.content
    })
    closeReplyBox()
    toast.success('回复已发布')
    await loadComments()
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '回复失败'))
  } finally {
    submittingReply.value = false
  }
}

async function handleToggleCommentLike(item: SpotCommentVO) {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后点赞')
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
    toast.error(getErrorMessage(e, '点赞操作失败'))
  }
}

async function handleDelete(item: SpotCommentVO) {
  const isRoot = item.parentId === 0
  const accepted = await confirm.open({
    title: isRoot ? '删除观展笔记' : '删除回复',
    message: isRoot ? '确定要删除这条观展笔记及其下属回复吗？' : '确定要删除这条回复吗？',
    detail: '删除后无法恢复。',
    confirmText: '确认删除',
    tone: 'danger'
  })
  if (!accepted) return
  try {
    await spotInteractionApi.deleteComment(props.spotId, item.id)
    toast.success('已删除')
    await loadComments()
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '删除失败'))
  }
}

watch(
  () => props.spotId,
  () => {
    page.value = 1
    sort.value = 'latest'
    closeReplyBox()
    loadComments()
  }
)

onMounted(loadComments)
</script>

<template>
  <section id="spot-comments" class="xuan-card rounded-2xl p-6 sm:p-8 space-y-6">
    <!-- Editorial Section Header -->
    <div class="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-ivory-200">
      <div class="space-y-1">
        <div class="editorial-kicker">Visitor Notes</div>
        <div class="flex flex-wrap items-center gap-3">
          <h2 class="font-serif text-xl sm:text-2xl font-bold text-ink-900 flex items-center gap-2">
            <MessageSquare class="w-5 h-5 text-cinnabar-600" />
            观展笔记与口碑
          </h2>
          <span class="text-xs px-2.5 py-0.5 rounded-md bg-ivory-200/80 text-ink-600 tabular-nums">
            {{ totalWithReplies }} 条互动
          </span>
        </div>
        <div class="flex items-center gap-2 text-xs text-ink-500 pt-0.5">
          <span
            v-if="avgRating !== null"
            class="inline-flex items-center gap-1 text-gilt-600 font-semibold tabular-nums"
          >
            <Star class="w-3.5 h-3.5 fill-gilt-500 text-gilt-500" />
            {{ avgRating.toFixed(1) }} 分
          </span>
          <span v-else>暂无评分</span>
          <span class="text-ivory-400">·</span>
          <span>持票观展游客发表笔记自动点亮认证印记</span>
        </div>
      </div>

      <div class="inline-flex p-1 rounded-xl bg-ivory-100 border border-ivory-300/80 text-xs font-medium">
        <button
          type="button"
          @click="switchSort('latest')"
          class="px-3.5 py-1.5 rounded-lg transition"
          :class="
            sort === 'latest'
              ? 'bg-ivory-50 text-ink-900 shadow-sm font-semibold border border-ivory-300/60'
              : 'text-ink-500 hover:text-ink-900'
          "
        >
          最新笔记
        </button>
        <button
          type="button"
          @click="switchSort('hot')"
          class="px-3.5 py-1.5 rounded-lg transition"
          :class="
            sort === 'hot'
              ? 'bg-ivory-50 text-ink-900 shadow-sm font-semibold border border-ivory-300/60'
              : 'text-ink-500 hover:text-ink-900'
          "
        >
          最热口碑
        </button>
      </div>
    </div>

    <SpotReviewComposer
      ref="composerRef"
      :is-authenticated="auth.isAuthenticated"
      :submitting="submitting"
      @submit="handleSubmitReview"
    />

    <!-- Comments List -->
    <div v-if="loading" class="space-y-4">
      <div v-for="n in 2" :key="n" class="h-28 rounded-xl bg-ivory-100 animate-pulse"></div>
    </div>

    <div
      v-else-if="comments.length === 0"
      class="py-12 text-center text-sm text-ink-500 bg-ivory-100/60 rounded-xl border border-dashed border-ivory-300"
    >
      尚未有游客留下观展笔记，欢迎写下您的第一份品鉴心得。
    </div>

    <div v-else class="divide-y divide-ivory-200">
      <SpotCommentItem
        v-for="item in comments"
        :key="item.id"
        :item="item"
        :replying="replyingToId === item.id"
        :replying-to-nickname="replyingToNickname"
        :submitting-reply="submittingReply"
        @toggle-like="handleToggleCommentLike"
        @open-reply="openReplyBox"
        @close-reply="closeReplyBox"
        @submit-reply="handleSubmitReply"
        @delete="handleDelete"
      />
    </div>

    <!-- Pagination -->
    <div v-if="total > size" class="flex justify-center items-center gap-3 pt-2">
      <button
        type="button"
        :disabled="page <= 1"
        @click="() => { page--; loadComments() }"
        class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-ivory-50 text-xs text-ink-700 disabled:opacity-40 hover:border-ink-500 transition"
      >
        上一页
      </button>
      <span class="text-xs text-ink-500 tabular-nums">
        第 {{ page }} / {{ Math.ceil(total / size) }} 页
      </span>
      <button
        type="button"
        :disabled="page * size >= total"
        @click="() => { page++; loadComments() }"
        class="px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-ivory-50 text-xs text-ink-700 disabled:opacity-40 hover:border-ink-500 transition"
      >
        下一页
      </button>
    </div>
  </section>
</template>
