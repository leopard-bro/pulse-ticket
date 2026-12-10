<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getErrorMessage, spotApi } from '@/api'
import { useSeckillQueue } from '@/composables/useSeckillQueue'
import { useSpotLike } from '@/composables/useSpotLike'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { formatCountdown, parseServerDateTime } from '@/utils/datetime'
import { formatPrice, isFreeAmount } from '@/utils/formatters'
import { getSpotCuratorialMeta, resolveSpotCover } from '@/utils/spotVisuals'
import type { SpotDetailVO } from '@/types/spot'
import SpotCommentSection from '@/components/spot/SpotCommentSection.vue'
import SeckillQueueModal from '@/components/spot/SeckillQueueModal.vue'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Heart,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  UserCheck,
  Zap
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()
const { toggleSpotLike } = useSpotLike()

const spotId = computed(() => Number(route.params.id))
const spot = ref<SpotDetailVO | null>(null)
const coverBroken = ref(false)
const loading = ref(true)

async function refreshSpotSilently() {
  try {
    spot.value = await spotApi.detail(spotId.value)
  } catch {
    // Non-blocking refresh after free ticket issuance
  }
}

const {
  booking,
  queueModalOpen,
  queueOrderNo,
  queueStatus,
  queueMessage,
  pollExhausted,
  submitSeckill,
  closeModal,
  closeAndGoOrders,
  goCashierNow,
  resetQueue
} = useSeckillQueue({
  onTicketIssued: refreshSpotSilently
})

const nowMs = ref(Date.now())
let countdownClock: number | null = null

const curatorialMeta = computed(() => (spot.value ? getSpotCuratorialMeta(spot.value) : null))
const resolvedCover = computed(() =>
  spot.value ? resolveSpotCover(spot.value, coverBroken.value) : null
)
const isFreePass = computed(() => isFreeAmount(spot.value?.basePrice))

const secondsUntilSale = computed(() => {
  const startMs = parseServerDateTime(spot.value?.saleStartTime)
  if (startMs === null) return 0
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
  if (!spot.value) {
    return { label: '加载中', cls: 'bg-ivory-200 text-ink-500 border border-ivory-300' }
  }
  if (spot.value.saleStatus !== 1) {
    return { label: '暂未开放', cls: 'bg-ivory-200 text-ink-500 border border-ivory-300' }
  }
  if (secondsUntilSale.value > 0) {
    return {
      label: `距开售 ${formatCountdown(secondsUntilSale.value)}`,
      cls: 'bg-gilt-100 text-gilt-600 border border-gilt-200'
    }
  }
  if ((spot.value.availableStock ?? 0) <= 0) {
    return { label: '本期已售罄', cls: 'bg-ivory-200 text-ink-500 border border-ivory-300' }
  }
  return {
    label: '热售中 · 不限时段',
    cls: 'bg-bronze-50 text-bronze-700 border border-bronze-200'
  }
})

async function loadData() {
  loading.value = true
  coverBroken.value = false
  try {
    spot.value = await spotApi.detail(spotId.value)
  } catch (e: unknown) {
    spot.value = null
    toast.error(getErrorMessage(e, '加载场馆详情失败'))
  } finally {
    loading.value = false
  }
}

function handleBuyPass() {
  if (!spot.value) return
  void submitSeckill(spot.value.id)
}

function enterVirtualTour() {
  if (!spot.value) return
  closeModal()
  router.push({
    path: `/spots/${spot.value.id}/virtual-tour`,
    query: { from: `/spots/${spot.value.id}` }
  })
}

function handleLike() {
  if (!spot.value) return
  void toggleSpotLike(spot.value, '请先登录后为该场馆赞赏')
}

function scrollToComments() {
  document.getElementById('spot-comments')?.scrollIntoView({ behavior: 'smooth' })
}

function handleCommentStatsChanged(payload: { commentCount: number; avgRating: number | null }) {
  if (!spot.value) return
  spot.value.commentCount = payload.commentCount
  spot.value.avgRating = payload.avgRating
}

watch(spotId, () => {
  resetQueue()
  loadData()
})

onMounted(() => {
  loadData()
  countdownClock = window.setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  if (countdownClock !== null) {
    window.clearInterval(countdownClock)
    countdownClock = null
  }
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
    <!-- Breadcrumb Back -->
    <RouterLink
      to="/"
      class="inline-flex items-center gap-1.5 text-xs sm:text-sm text-ink-500 hover:text-cinnabar-600 transition mb-6"
    >
      <ArrowLeft class="w-4 h-4" />
      返回展馆大厅
    </RouterLink>

    <!-- Loading Skeleton matching 8+4 Grid -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div class="lg:col-span-8 space-y-6">
        <div class="aspect-[16/9] bg-ivory-50 rounded-2xl border border-ivory-300 animate-pulse"></div>
        <div class="h-44 bg-ivory-50 rounded-2xl border border-ivory-300 animate-pulse"></div>
      </div>
      <div class="lg:col-span-4">
        <div class="h-80 bg-ivory-50 rounded-2xl border border-ivory-300 animate-pulse"></div>
      </div>
    </div>

    <!-- Main 8-Col Content + 4-Col Sticky Pass Sidebar (Mobile naturally orders Intro -> Pass -> Comments) -->
    <div
      v-else-if="spot && curatorialMeta"
      class="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start animate-fade-up"
    >
      <!-- Left Column Top (8 cols): Exhibition Visual + Editorial Venue Intro -->
      <div class="lg:col-span-8 lg:col-start-1 space-y-6">
        <!-- Exhibition Visual Plate -->
        <div class="bg-ivory-50 border border-ivory-300 rounded-2xl p-2 shadow-curatorial">
          <div
            class="relative aspect-[16/9] rounded-xl overflow-hidden bg-gradient-to-br"
            :class="curatorialMeta.fallbackGradient"
          >
            <img
              v-if="resolvedCover"
              :src="resolvedCover"
              :alt="spot.name"
              @error="coverBroken = true"
              class="w-full h-full object-cover"
            />
            <div v-else class="w-full h-full relative flex flex-col items-center justify-center p-8 text-center">
              <div class="absolute inset-4 border border-gilt-300/25 rounded-lg pointer-events-none"></div>
              <div class="w-16 h-16 rounded-lg seal-mark text-2xl shadow-lg mb-3">
                {{ curatorialMeta.sealChar }}
              </div>
              <div class="font-serif text-2xl font-bold text-ivory-50 tracking-[0.18em]">
                {{ spot.name }}
              </div>
              <div class="text-xs text-gilt-200/80 tracking-[0.18em] mt-2">
                {{ curatorialMeta.eraTag }}
              </div>
            </div>

            <div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-950/60 to-transparent pointer-events-none"></div>

            <div class="absolute top-3.5 left-3.5">
              <span
                v-if="spot.virtualTourEnabled"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-ink-950/80 backdrop-blur-md border border-gilt-300/35 text-[11px] font-medium text-gilt-100"
              >
                <Sparkles class="w-3 h-3 text-gilt-300" />
                {{ curatorialMeta.highlightLabel }}
              </span>
              <span
                v-else
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-ink-950/70 backdrop-blur-md border border-white/15 text-[11px] text-ivory-200"
              >
                3D 展馆筹备中
              </span>
            </div>
          </div>
        </div>

        <!-- Editorial Venue Narrative -->
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 text-xs">
              <span class="w-6 h-6 rounded seal-mark text-xs shrink-0">{{ curatorialMeta.sealChar }}</span>
              <span class="font-mono font-semibold tracking-[0.18em] text-gilt-600">{{ curatorialMeta.plateNo }}</span>
              <span class="text-ivory-400">·</span>
              <span class="text-ink-600 font-medium">{{ spot.city }} · 数字文博特展</span>
            </div>

            <!-- Quiet Curatorial Interactions -->
            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="handleLike"
                class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-medium transition"
                :class="
                  spot.likedByMe
                    ? 'bg-cinnabar-600 border-cinnabar-600 text-ivory-50 hover:bg-cinnabar-700'
                    : 'bg-ivory-50 border-ivory-300 text-ink-800 hover:border-cinnabar-500 hover:text-cinnabar-600'
                "
              >
                <Heart class="w-3.5 h-3.5" :class="{ 'fill-current': spot.likedByMe }" />
                <span>{{ spot.likedByMe ? '已赞赏' : '赞赏' }}</span>
                <span class="tabular-nums opacity-85">{{ spot.likeCount }}</span>
              </button>

              <button
                type="button"
                @click="scrollToComments"
                class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-ink-400 text-xs font-medium text-ink-700 transition"
              >
                <MessageSquare class="w-3.5 h-3.5 text-ink-500" />
                <span class="tabular-nums">{{ spot.commentCount }}</span>
                <span
                  v-if="spot.avgRating !== null"
                  class="inline-flex items-center gap-0.5 text-gilt-600 font-semibold ml-0.5"
                >
                  <Star class="w-3.5 h-3.5 fill-gilt-500 text-gilt-500" />
                  {{ spot.avgRating.toFixed(1) }}
                </span>
              </button>
            </div>
          </div>

          <div>
            <h1 class="font-serif text-3xl sm:text-4xl font-bold text-ink-900 tracking-wide leading-tight">
              {{ spot.name }}
            </h1>
            <div class="text-xs sm:text-sm text-gilt-600 font-medium mt-1.5 tracking-wide">
              {{ curatorialMeta.eraTag }}
            </div>
          </div>

          <p class="text-sm sm:text-[15px] text-ink-700 leading-[1.85]">
            {{ spot.summary }}
          </p>

          <!-- Key Venue Facts -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs text-ink-600">
            <div class="flex items-start gap-2.5 bg-ivory-50 border border-ivory-300/80 rounded-xl px-4 py-3">
              <MapPin class="w-4 h-4 text-cinnabar-600 shrink-0 mt-0.5" />
              <div>
                <div class="text-[10px] text-ink-400">场馆坐标</div>
                <div class="text-ink-800 font-medium mt-0.5">{{ spot.address }}</div>
              </div>
            </div>
            <div class="flex items-start gap-2.5 bg-ivory-50 border border-ivory-300/80 rounded-xl px-4 py-3">
              <Clock class="w-4 h-4 text-cinnabar-600 shrink-0 mt-0.5" />
              <div>
                <div class="text-[10px] text-ink-400">虚拟展馆开放</div>
                <div class="text-ink-800 font-medium mt-0.5">全天候开放 · 不限游览场次</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column (4 cols, spans both rows on desktop so sticky glides alongside comments!) -->
      <aside class="lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-2 lg:h-full">
        <div class="lg:sticky lg:top-24 xuan-card rounded-2xl overflow-hidden shadow-curatorial">
          <!-- Top Gilt/Cinnabar Accent Line -->
          <div class="h-1 w-full bg-gradient-to-r from-cinnabar-700 via-gilt-500 to-ink-900"></div>

          <!-- Upper Ticket Face: Title, Badge, Price & Seal -->
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Ticket class="w-4 h-4 text-cinnabar-600 shrink-0" />
                <span class="font-serif text-base font-bold text-ink-900">3D 数字参观通票</span>
              </div>
              <span
                class="text-[11px] px-2.5 py-0.5 rounded-md font-semibold tabular-nums whitespace-nowrap"
                :class="passStatusBadge.cls"
              >
                {{ passStatusBadge.label }}
              </span>
            </div>

            <div class="flex items-end justify-between gap-3 pt-1">
              <div>
                <div class="text-[10px] tracking-[0.2em] uppercase text-ink-400">Digital Pass</div>
                <div
                  class="font-serif text-3xl font-bold tabular-nums mt-0.5 leading-none"
                  :class="isFreePass ? 'text-bronze-700' : 'text-cinnabar-600'"
                >
                  {{ formatPrice(spot.basePrice, '免费') }}
                </div>
              </div>
              <div class="px-2 py-1 rounded seal-outline text-[10px] leading-tight text-center shrink-0">
                博境<br />通票
              </div>
            </div>

            <!-- Stock Bar -->
            <div class="space-y-1.5 pt-1">
              <div class="flex items-baseline justify-between text-xs">
                <span class="text-ink-500">限量发行余量</span>
                <span class="tabular-nums text-ink-600">
                  剩余 <strong class="font-serif text-sm text-ink-900">{{ spot.availableStock ?? 0 }}</strong> / {{ spot.totalStock ?? 0 }} 份
                </span>
              </div>
              <div class="h-1.5 w-full bg-ivory-200 rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-500"
                  :class="stockPercent > 25 ? 'bg-bronze-600' : 'bg-cinnabar-600'"
                  :style="{ width: `${stockPercent}%` }"
                ></div>
              </div>
            </div>
          </div>

          <!-- Horizontal Perforated Tear Line with Side Notches -->
          <div class="relative border-t border-dashed border-ivory-400">
            <div class="absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-ivory-100 border-r border-ivory-300"></div>
            <div class="absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full bg-ivory-100 border-l border-ivory-300"></div>
          </div>

          <!-- Lower Ticket Stub: Action CTA + Account & Refund Guarantees -->
          <div class="p-6 bg-ivory-100/70 space-y-4">
            <div class="space-y-2.5">
              <template v-if="spot.hasValidTicket">
                <button
                  v-if="spot.virtualTourEnabled"
                  type="button"
                  @click="enterVirtualTour"
                  class="w-full px-5 py-3 rounded-xl bg-ink-900 hover:bg-ink-800 text-gilt-100 text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition border border-gilt-500/30"
                >
                  <Compass class="w-4 h-4 text-gilt-300" />
                  {{ auth.isAdmin ? '管理员 3D 展馆预览' : '已持票 · 步入 3D 实景展馆' }}
                </button>
                <div
                  v-else
                  class="w-full px-4 py-2.5 rounded-xl bg-bronze-50 border border-bronze-200 text-bronze-800 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 class="w-4 h-4 shrink-0" />
                  已持本馆通票（3D 展馆筹备中）
                </div>
                <RouterLink
                  to="/orders"
                  class="w-full px-4 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-ink-700 text-xs font-medium transition inline-flex items-center justify-center"
                >
                  查看我的数字票根
                </RouterLink>
              </template>

              <button
                v-else
                type="button"
                :disabled="booking || (auth.isAuthenticated && !isPassBookable)"
                @click="handleBuyPass"
                class="w-full px-6 py-3 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:bg-ivory-300 disabled:text-ink-400 text-ivory-50 font-semibold text-sm shadow-sm transition inline-flex items-center justify-center gap-2"
              >
                <Zap class="w-4 h-4" />
                {{
                  booking
                    ? '正在锁定票额...'
                    : !auth.isAuthenticated
                      ? '登录后申领数字通票'
                      : secondsUntilSale > 0
                        ? `即将开售 (${formatCountdown(secondsUntilSale)})`
                        : (spot.availableStock ?? 0) <= 0
                          ? '本期通票已售罄'
                          : isFreePass
                            ? '免费申领数字通票'
                            : `立即抢购（${formatPrice(spot.basePrice)}）`
                }}
              </button>
            </div>

            <!-- Quiet Account & Refund Footnotes -->
            <div class="pt-3 border-t border-ivory-300/70 space-y-2 text-[11px] text-ink-600">
              <div class="flex items-start gap-2">
                <UserCheck class="w-3.5 h-3.5 text-bronze-600 shrink-0 mt-0.5" />
                <span v-if="auth.isAuthenticated && auth.user">
                  申领账号：<strong class="text-ink-900">{{ auth.user.nickname || auth.user.username }}</strong>
                  <span class="text-ink-400">（每账号限领 1 份）</span>
                </span>
                <span v-else>本人账号直购，无需填报他人身份信息（每账号限领 1 份）</span>
              </div>
              <div class="flex items-center gap-2 text-bronze-700">
                <ShieldCheck class="w-3.5 h-3.5 shrink-0" />
                <span>支持随时自助退票，原路退款并释放名额</span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- Left Column Bottom (8 cols): Visitor Reviews -->
      <div class="lg:col-span-8 lg:col-start-1 pt-2">
        <SpotCommentSection :spot-id="spot.id" @stats-changed="handleCommentStatsChanged" />
      </div>
    </div>

    <!-- Graceful Error / Retry State -->
    <div v-else class="xuan-card rounded-2xl p-14 text-center space-y-3">
      <div class="w-11 h-11 rounded-lg seal-outline mx-auto text-base">阙</div>
      <div class="font-serif text-lg font-bold text-ink-900">暂未获取到场馆档案</div>
      <p class="text-xs text-ink-500">请确认后端服务已启动，或点击下方按钮重新加载该场馆。</p>
      <div class="pt-2 flex items-center justify-center gap-2.5">
        <button
          type="button"
          @click="loadData"
          class="px-4 py-2 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-ivory-50 text-xs font-semibold transition"
        >
          重新加载
        </button>
        <RouterLink
          to="/"
          class="px-4 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-xs font-medium text-ink-700 transition"
        >
          返回展馆大厅
        </RouterLink>
      </div>
    </div>

    <SeckillQueueModal
      :open="queueModalOpen"
      :order-no="queueOrderNo"
      :status="queueStatus"
      :message="queueMessage"
      :poll-exhausted="pollExhausted"
      :spot-name="spot?.name"
      :virtual-tour-enabled="spot?.virtualTourEnabled"
      @close="closeModal"
      @go-orders="(hl) => closeAndGoOrders(hl)"
      @go-cashier="goCashierNow"
      @enter-tour="enterVirtualTour"
    />
  </div>
</template>
