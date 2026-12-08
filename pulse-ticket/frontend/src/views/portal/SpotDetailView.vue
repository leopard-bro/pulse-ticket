<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { orderApi, spotApi, spotInteractionApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { SpotDetailVO } from '@/types/api'
import SpotCommentSection from '@/components/SpotCommentSection.vue'
import {
  MapPin,
  ShieldCheck,
  Zap,
  Loader2,
  CheckCircle2,
  ArrowLeft,
  Heart,
  MessageSquare,
  Star,
  Compass,
  Ticket,
  UserCheck,
  Clock
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()

const spotId = Number(route.params.id)
const spot = ref<SpotDetailVO | null>(null)
const coverBroken = ref(false)
const loading = ref(true)

// Live clock for on-sale countdown
const nowMs = ref(Date.now())
let countdownClock: number | null = null

// Seckill Queuing Modal
const booking = ref(false)
const queueModalOpen = ref(false)
const queueOrderNo = ref('')
const queueStatus = ref('QUEUING')
const queueMessage = ref('正在为您锁定限量数字门票...')
let pollTimer: number | null = null

const isFreePass = computed(() => Number(spot.value?.basePrice ?? 0) === 0)

const secondsUntilSale = computed(() => {
  const raw = spot.value?.saleStartTime
  if (!raw) return 0
  const startMs = new Date(raw.replace(' ', 'T')).getTime()
  if (Number.isNaN(startMs)) return 0
  return Math.max(0, Math.ceil((startMs - nowMs.value) / 1000))
})

const isPassBookable = computed(() => {
  if (!spot.value) return false
  if (spot.value.saleStatus !== 1) return false
  if ((spot.value.availableStock ?? 0) <= 0) return false
  if (secondsUntilSale.value > 0) return false
  return true
})

const stockPercent = computed(() => {
  const total = spot.value?.totalStock ?? 0
  const avail = spot.value?.availableStock ?? 0
  if (!total) return 0
  return Math.max(0, Math.min(100, Math.round((avail / total) * 100)))
})

const passStatusBadge = computed(() => {
  if (!spot.value) return { label: '加载中', cls: 'bg-slate-200 text-slate-600' }
  if (spot.value.saleStatus !== 1) return { label: '暂未开放', cls: 'bg-slate-200 text-slate-600' }
  if (secondsUntilSale.value > 0) {
    return { label: `待开售 ${formatCountdown(secondsUntilSale.value)}`, cls: 'bg-amber-100 text-amber-800' }
  }
  if ((spot.value.availableStock ?? 0) <= 0) return { label: '已售罄', cls: 'bg-slate-200 text-slate-600' }
  return { label: '热售中 · 不限时段', cls: 'bg-emerald-100 text-emerald-800' }
})

function formatCountdown(totalSec: number): string {
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

async function loadData() {
  loading.value = true
  try {
    spot.value = await spotApi.detail(spotId)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载景区详情失败')
  } finally {
    loading.value = false
  }
}

async function handleBuyPass() {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后使用本人账号购票')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (!spot.value) return

  booking.value = true
  try {
    const res = await orderApi.seckill({ spotId: spot.value.id })
    queueOrderNo.value = res.orderNo
    queueStatus.value = res.status
    queueMessage.value = res.message
    queueModalOpen.value = true
    startPolling(res.orderNo)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '抢购失败')
  } finally {
    booking.value = false
  }
}

function startPolling(orderNo: string) {
  stopPolling()
  let attempts = 0
  pollTimer = window.setInterval(async () => {
    attempts++
    try {
      const res = await orderApi.pollResult(orderNo)
      queueStatus.value = res.status
      queueMessage.value = res.message
      if (res.status === 'PAID') {
        stopPolling()
        toast.success('领取成功！3D 虚拟参观门票已自动发放至您的账号')
        window.setTimeout(() => {
          queueModalOpen.value = false
          router.push({ path: '/orders', query: { highlight: orderNo } })
        }, 700)
      } else if (res.status === 'UNPAID') {
        stopPolling()
        toast.success('锁定门票成功！正在前往收银台')
        window.setTimeout(() => {
          queueModalOpen.value = false
          router.push(`/cashier/${orderNo}`)
        }, 700)
      } else if (res.status === 'FAILED' || res.status === 'CLOSED_TIMEOUT') {
        stopPolling()
        toast.error(res.message || '抢购未成功')
      }
    } catch {
      // keep polling briefly
    }
    if (attempts >= 20) {
      stopPolling()
      queueMessage.value = '订单仍在异步建单队列中，您可前往「我的门票」查看最新进度'
    }
  }, 800)
}

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
}

const togglingSpotLike = ref(false)

async function handleToggleSpotLike() {
  if (!spot.value) return
  if (!auth.isAuthenticated) {
    toast.info('请先登录后为该景点点赞')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (togglingSpotLike.value) return
  togglingSpotLike.value = true
  const prevLiked = spot.value.likedByMe
  const prevCount = spot.value.likeCount
  spot.value.likedByMe = !prevLiked
  spot.value.likeCount = Math.max(0, prevCount + (spot.value.likedByMe ? 1 : -1))
  try {
    const res = await spotInteractionApi.toggleSpotLike(spot.value.id)
    spot.value.likedByMe = res.liked
    spot.value.likeCount = res.likeCount
  } catch (e: unknown) {
    spot.value.likedByMe = prevLiked
    spot.value.likeCount = prevCount
    toast.error(e instanceof Error ? e.message : '点赞失败')
  } finally {
    togglingSpotLike.value = false
  }
}

function scrollToComments() {
  document.getElementById('spot-comments')?.scrollIntoView({ behavior: 'smooth' })
}

function handleCommentStatsChanged(payload: { commentCount: number; avgRating: number | null }) {
  if (!spot.value) return
  spot.value.commentCount = payload.commentCount
  spot.value.avgRating = payload.avgRating
}

onMounted(() => {
  loadData()
  countdownClock = window.setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  stopPolling()
  if (countdownClock !== null) {
    window.clearInterval(countdownClock)
    countdownClock = null
  }
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <RouterLink to="/" class="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-cinnabar-600 mb-5">
      <ArrowLeft class="w-4 h-4" />
      返回景区大厅
    </RouterLink>

    <div v-if="loading" class="bg-white rounded-2xl h-96 border border-ivory-300 animate-pulse"></div>

    <div v-else-if="spot" class="space-y-6">
      <!-- Spot Overview & Direct Account-Bound 3D Pass Purchase Card -->
      <div class="bg-white rounded-2xl border border-ivory-300 overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
        <!-- Left Cover -->
        <div class="lg:col-span-5 h-64 lg:h-auto bg-gradient-to-br from-ink-900 via-ink-800 to-cinnabar-700 relative">
          <img
            v-if="spot.coverUrl && !coverBroken"
            :src="spot.coverUrl"
            :alt="spot.name"
            @error="coverBroken = true"
            class="w-full h-full object-cover"
          />
          <div v-else class="w-full h-full flex items-center justify-center font-serif text-3xl font-bold text-amber-100/90 tracking-widest p-6 text-center">
            {{ spot.name }}
          </div>
          <span class="absolute top-4 left-4 px-3 py-1 rounded-full bg-ink-900/75 text-white text-xs font-medium backdrop-blur-sm">
            {{ spot.city }} · 线上 3D 展馆
          </span>
          <span
            v-if="spot.virtualTourEnabled"
            class="absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/95 text-ink-900 text-xs font-bold shadow"
          >
            <Compass class="w-3.5 h-3.5" />
            支持 3D 实景漫游
          </span>
        </div>

        <!-- Right Details + Pass Box -->
        <div class="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between space-y-5">
          <div>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900">{{ spot.name }}</h1>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  @click="handleToggleSpotLike"
                  class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition shadow-sm"
                  :class="
                    spot.likedByMe
                      ? 'bg-cinnabar-600 border-cinnabar-600 text-white hover:bg-cinnabar-700'
                      : 'bg-ivory-50 border-ivory-300 text-ink-800 hover:border-cinnabar-400 hover:text-cinnabar-600'
                  "
                >
                  <Heart class="w-4 h-4" :class="{ 'fill-current': spot.likedByMe }" />
                  <span>{{ spot.likedByMe ? '已点赞' : '点赞' }}</span>
                  <span class="tabular-nums opacity-90">({{ spot.likeCount }})</span>
                </button>
                <button
                  type="button"
                  @click="scrollToComments"
                  class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-ivory-300 bg-white hover:bg-ivory-100 text-xs font-medium text-ink-800 transition"
                >
                  <MessageSquare class="w-4 h-4 text-cinnabar-600" />
                  <span class="tabular-nums">{{ spot.commentCount }} 条评论</span>
                  <span v-if="spot.avgRating !== null" class="inline-flex items-center gap-0.5 text-amber-600 font-semibold ml-0.5">
                    <Star class="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {{ spot.avgRating.toFixed(1) }}
                  </span>
                </button>
              </div>
            </div>

            <p class="mt-3 text-sm text-slate-600 leading-relaxed">{{ spot.summary }}</p>

            <div class="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <div class="inline-flex items-center gap-1.5 bg-ivory-100 px-3 py-2 rounded-xl">
                <MapPin class="w-3.5 h-3.5 text-cinnabar-600 shrink-0" />
                <span>{{ spot.address }}</span>
              </div>
              <div class="inline-flex items-center gap-1.5 bg-ivory-100 px-3 py-2 rounded-xl">
                <Clock class="w-3.5 h-3.5 text-cinnabar-600 shrink-0" />
                <span>线上 3D 全天候开放 · 不限游览场次</span>
              </div>
            </div>
          </div>

          <!-- Account-Bound 3D Digital Pass Card -->
          <div class="rounded-2xl border border-ivory-300 bg-ivory-50/80 p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Ticket class="w-4 h-4 text-cinnabar-600" />
                <span class="font-serif text-base font-bold text-ink-900">3D 虚拟参观数字通票</span>
              </div>
              <span
                class="text-[11px] px-2.5 py-0.5 rounded-full font-semibold tabular-nums"
                :class="passStatusBadge.cls"
              >
                {{ passStatusBadge.label }}
              </span>
            </div>

            <!-- Stock Bar -->
            <div class="space-y-1.5">
              <div class="flex items-baseline justify-between text-xs">
                <span class="text-slate-500">限量发行余票</span>
                <span class="tabular-nums text-slate-600">
                  剩余 <strong class="text-ink-900 text-sm">{{ spot.availableStock ?? 0 }}</strong> / {{ spot.totalStock ?? 0 }} 张
                </span>
              </div>
              <div class="h-2 w-full bg-ivory-200 rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full transition-all"
                  :class="stockPercent > 25 ? 'bg-emerald-500' : 'bg-amber-500'"
                  :style="{ width: `${stockPercent}%` }"
                ></div>
              </div>
            </div>

            <!-- Account binding info (no third-party visitors) -->
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
              <div class="inline-flex items-center gap-1.5">
                <UserCheck class="w-4 h-4 text-emerald-600 shrink-0" />
                <span v-if="auth.isAuthenticated && auth.user">
                  购票账号：<strong class="text-ink-900">{{ auth.user.nickname || auth.user.username }}</strong>
                  <span class="text-slate-400 ml-1">(@{{ auth.user.username }} · 每账号限购 1 张)</span>
                </span>
                <span v-else>本人账号直接购票，无需填写他人身份信息（每账号限购 1 张）</span>
              </div>
              <div class="inline-flex items-center gap-1 text-emerald-700">
                <ShieldCheck class="w-3.5 h-3.5" />
                <span>支持随时自助退票</span>
              </div>
            </div>

            <!-- Price & Primary Action -->
            <div class="pt-3 border-t border-ivory-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div class="text-[11px] text-slate-400">通票价格</div>
                <div
                  class="text-2xl font-bold tabular-nums"
                  :class="isFreePass ? 'text-emerald-700' : 'text-cinnabar-600'"
                >
                  {{ isFreePass ? '免费' : `¥${Number(spot.basePrice).toFixed(2)}` }}
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                <!-- Already owns pass -->
                <template v-if="spot.hasValidTicket">
                  <button
                    v-if="spot.virtualTourEnabled"
                    type="button"
                    @click="router.push(`/spots/${spot.id}/virtual-tour`)"
                    class="px-6 py-3 rounded-xl bg-gradient-to-r from-ink-900 to-cinnabar-700 hover:from-ink-800 hover:to-cinnabar-600 text-amber-100 text-sm font-bold inline-flex items-center gap-2 shadow-md transition"
                  >
                    <Compass class="w-4 h-4 text-amber-300" />
                    {{ auth.isAdmin ? '管理员 3D 预览' : '已持票 · 立即进入 3D 虚拟实景' }}
                  </button>
                  <span
                    v-else
                    class="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 class="w-4 h-4" />
                    您已持有本场馆门票（3D 场景筹备中）
                  </span>
                  <button
                    type="button"
                    @click="router.push('/orders')"
                    class="px-4 py-3 rounded-xl border border-ivory-300 bg-white hover:bg-ivory-100 text-slate-700 text-xs font-semibold transition"
                  >
                    查看我的门票
                  </button>
                </template>

                <!-- Purchase CTA -->
                <button
                  v-else
                  type="button"
                  :disabled="booking || (auth.isAuthenticated && !isPassBookable)"
                  @click="handleBuyPass"
                  class="px-7 py-3 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:bg-slate-300 text-white font-semibold text-sm shadow-sm transition inline-flex items-center justify-center gap-2"
                >
                  <Zap class="w-4 h-4" />
                  {{
                    booking
                      ? '正在锁定门票...'
                      : !auth.isAuthenticated
                        ? '登录后立即获取门票'
                        : secondsUntilSale > 0
                          ? `即将开售 (${formatCountdown(secondsUntilSale)})`
                          : (spot.availableStock ?? 0) <= 0
                            ? '当前门票已售罄'
                            : isFreePass
                              ? '免费领取 3D 参观票'
                              : `立即抢购（¥${Number(spot.basePrice).toFixed(2)}）`
                  }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Preserved Visitor Reviews & Multi-level Comments -->
      <SpotCommentSection :spot-id="spot.id" @stats-changed="handleCommentStatsChanged" />
    </div>

    <!-- Async Queuing Poll Modal -->
    <div v-if="queueModalOpen" class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl border border-ivory-300">
        <div
          class="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center"
          :class="queueStatus === 'UNPAID' || queueStatus === 'PAID' ? 'bg-emerald-100 text-emerald-600' : 'bg-cinnabar-50 text-cinnabar-600'"
        >
          <CheckCircle2 v-if="queueStatus === 'UNPAID' || queueStatus === 'PAID'" class="w-7 h-7" />
          <Loader2 v-else class="w-7 h-7 animate-spin" />
        </div>
        <h3 class="font-serif text-lg font-bold text-ink-900">
          {{
            queueStatus === 'PAID'
              ? '免费领票成功！'
              : queueStatus === 'UNPAID'
                ? '锁定门票成功！'
                : '抢票排队受理中'
          }}
        </h3>
        <p class="text-xs text-slate-500 mt-1 tabular-nums">订单号：{{ queueOrderNo }}</p>
        <p class="text-sm text-slate-700 mt-3">{{ queueMessage }}</p>
        <div class="mt-5 flex justify-center gap-2">
          <button
            v-if="queueStatus !== 'UNPAID' && queueStatus !== 'PAID'"
            @click="() => { stopPolling(); queueModalOpen = false; router.push('/orders') }"
            class="px-4 py-2 rounded-xl border border-ivory-300 text-xs font-medium text-slate-700 hover:bg-ivory-100"
          >
            前往我的门票查看
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
