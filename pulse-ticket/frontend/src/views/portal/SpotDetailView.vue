<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { orderApi, spotApi, spotInteractionApi, visitorApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { SlotAvailabilityVO, SpotDetailVO, VisitorVO } from '@/types/api'
import SpotCommentSection from '@/components/SpotCommentSection.vue'
import {
  MapPin,
  Clock,
  ShieldAlert,
  Users,
  Plus,
  Zap,
  Loader2,
  CheckCircle2,
  ArrowLeft,
  Heart,
  MessageSquare,
  Star,
  Compass
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()

const spotId = Number(route.params.id)
const spot = ref<SpotDetailVO | null>(null)
const coverBroken = ref(false)
const slots = ref<SlotAvailabilityVO[]>([])
const visitors = ref<VisitorVO[]>([])
const loading = ref(true)

const selectedDate = ref('')
const selectedSlotId = ref<number | null>(null)
const selectedVisitorId = ref<number | null>(null)

// Quick Add Visitor modal
const showAddVisitor = ref(false)
const addingVisitor = ref(false)
const visitorForm = reactive({ realName: '', idCard: '', phone: '', isDefault: false })

// Seckill Queuing Modal
const booking = ref(false)
const queueModalOpen = ref(false)
const queueOrderNo = ref('')
const queueStatus = ref('QUEUING')
const queueMessage = ref('正在进入 Redis 原子预扣与异步建单队列...')
let pollTimer: number | null = null

const distinctDates = computed(() => {
  const set = new Set<string>()
  slots.value.forEach((s) => set.add(s.playDate))
  return Array.from(set).sort()
})

const slotsForDate = computed(() =>
  slots.value.filter((s) => s.playDate === selectedDate.value)
)

const selectedSlot = computed(() =>
  slots.value.find((s) => s.slotId === selectedSlotId.value) || null
)

async function loadData() {
  loading.value = true
  try {
    const [spotData, slotData] = await Promise.all([
      spotApi.detail(spotId),
      spotApi.slots(spotId)
    ])
    spot.value = spotData
    slots.value = slotData
    if (distinctDates.value.length > 0 && !selectedDate.value) {
      selectedDate.value = distinctDates.value[0]
    }
    const firstBookable = slotsForDate.value.find((s) => s.bookable) || slotsForDate.value[0]
    selectedSlotId.value = firstBookable ? firstBookable.slotId : null

    if (auth.isAuthenticated) {
      await loadVisitors()
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载景区详情失败')
  } finally {
    loading.value = false
  }
}

async function loadVisitors() {
  try {
    visitors.value = await visitorApi.list()
    const def = visitors.value.find((v) => v.default) || visitors.value[0]
    if (def) selectedVisitorId.value = def.id
  } catch {
    // ignore if unauthenticated
  }
}

function chooseDate(d: string) {
  selectedDate.value = d
  const first = slots.value.find((s) => s.playDate === d && s.bookable) || slots.value.find((s) => s.playDate === d)
  selectedSlotId.value = first ? first.slotId : null
}

async function handleAddVisitor() {
  addingVisitor.value = true
  try {
    const created = await visitorApi.create(visitorForm)
    visitors.value.push(created)
    selectedVisitorId.value = created.id
    showAddVisitor.value = false
    visitorForm.realName = ''
    visitorForm.idCard = ''
    visitorForm.phone = ''
    toast.success('已新增实名出行人')
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '新增出行人失败')
  } finally {
    addingVisitor.value = false
  }
}

async function handleSeckill() {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后再进行实名抢票预约')
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (!selectedSlotId.value) {
    toast.error('请先选择预约场次')
    return
  }
  if (!selectedVisitorId.value) {
    toast.error('请先选择或新增一位实名出行人')
    return
  }

  booking.value = true
  try {
    const res = await orderApi.seckill({
      slotId: selectedSlotId.value,
      visitorId: selectedVisitorId.value
    })
    queueOrderNo.value = res.orderNo
    queueStatus.value = res.status
    queueMessage.value = res.message
    queueModalOpen.value = true
    startPolling(res.orderNo)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '抢票失败')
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
      if (res.status === 'UNPAID') {
        stopPolling()
        toast.success('锁定票源成功！正在前往收银台')
        window.setTimeout(() => {
          queueModalOpen.value = false
          router.push(`/cashier/${orderNo}`)
        }, 700)
      } else if (res.status === 'FAILED' || res.status === 'CLOSED_TIMEOUT') {
        stopPolling()
        toast.error(res.message || '抢票未成功')
      }
    } catch {
      // keep polling briefly
    }
    if (attempts >= 20) {
      stopPolling()
      queueMessage.value = '订单仍在异步建单队列中，您可前往「我的订单」查看最新进度'
    }
  }, 800)
}

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
}

function stockPercent(slot: SlotAvailabilityVO): number {
  if (!slot.totalStock) return 0
  return Math.max(0, Math.min(100, Math.round((slot.availableStock / slot.totalStock) * 100)))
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

onMounted(loadData)
onUnmounted(stopPolling)
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <RouterLink to="/" class="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-cinnabar-600 mb-5">
      <ArrowLeft class="w-4 h-4" />
      返回景区列表
    </RouterLink>

    <div v-if="loading" class="bg-white rounded-2xl h-96 border border-ivory-300 animate-pulse"></div>

    <div v-else-if="spot" class="space-y-6">
      <!-- Spot Header Card -->
      <div class="bg-white rounded-2xl border border-ivory-300 overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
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
          <span class="absolute top-4 left-4 px-3 py-1 rounded-full bg-ink-900/75 text-white text-xs font-medium">
            {{ spot.city }} · {{ spot.code }}
          </span>
          <span
            v-if="spot.virtualTourEnabled"
            class="absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/95 text-ink-900 text-xs font-bold shadow"
          >
            <Compass class="w-3.5 h-3.5" />
            支持 3D 实景漫游
          </span>
        </div>
        <div class="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between">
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

            <div class="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
              <div class="flex items-center gap-2 bg-ivory-100 px-3.5 py-2.5 rounded-xl">
                <Clock class="w-4 h-4 text-cinnabar-600 shrink-0" />
                <span>开放时段：{{ spot.openHours }}</span>
              </div>
              <div class="flex items-center gap-2 bg-ivory-100 px-3.5 py-2.5 rounded-xl">
                <MapPin class="w-4 h-4 text-cinnabar-600 shrink-0" />
                <span class="truncate">{{ spot.address }}</span>
              </div>
            </div>
          </div>

          <div class="mt-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <ShieldAlert class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>实名预约须知：</strong>每张有效身份证件同一场次限购 1 张；开场前
              <strong>{{ spot.refundDeadlineHours }} 小时</strong>支持免费退票，未支付订单 15 分钟后自动释放库存。
            </div>
          </div>

          <!-- 3D Virtual Tour Banner -->
          <div
            v-if="spot.virtualTourEnabled"
            class="mt-4 p-4 rounded-xl bg-gradient-to-r from-ink-900 via-ink-800 to-cinnabar-700 text-white flex flex-wrap items-center justify-between gap-3 shadow-sm"
          >
            <div>
              <div class="font-serif text-sm font-bold text-amber-200 flex items-center gap-1.5">
                <Compass class="w-4 h-4 text-amber-300" />
                3D 虚拟建模实景漫游（第一人称 ⇄ 全景鸟瞰）
              </div>
              <p class="text-[11px] text-slate-200 mt-0.5">
                {{
                  spot.hasValidTicket || auth.isAdmin
                    ? `您已具备入园资格，可随时进入「${spot.name}」3D 虚拟实景沉浸漫游。`
                    : `购买并支付本景区门票后即可解锁「${spot.name}」3D 实景入园权限，支持第一人称漫步与全景鸟瞰自由切换。`
                }}
              </p>
            </div>
            <button
              v-if="spot.hasValidTicket || auth.isAdmin"
              type="button"
              @click="router.push(`/spots/${spot.id}/virtual-tour`)"
              class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-ink-900 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow transition"
            >
              <Compass class="w-3.5 h-3.5" />
              {{ auth.isAdmin && !spot.hasValidTicket ? '管理员 3D 预览' : '进入 3D 虚拟实景' }}
            </button>
            <span
              v-else
              class="px-3 py-1.5 rounded-lg bg-white/15 border border-white/20 text-[11px] text-amber-100 shrink-0"
            >
              购票后解锁
            </span>
          </div>
        </div>
      </div>

      <!-- Booking Panel -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left: Date & Time Slots -->
        <div class="lg:col-span-7 bg-white rounded-2xl border border-ivory-300 p-6 shadow-sm space-y-5">
          <div>
            <h2 class="font-serif text-lg font-bold text-ink-900">第一步：选择游览日期与时段</h2>
            <p class="text-xs text-slate-500 mt-0.5">若场次未开启 Redis 预热，可切至运营台一键预热库存后体验高并发抢票</p>
          </div>

          <div v-if="distinctDates.length === 0" class="p-8 text-center text-sm text-slate-500 bg-ivory-100 rounded-xl">
            当前日期区间暂无可预约场次，管理员可在「运营台 → 景区放票」批量排期。
          </div>

          <template v-else>
            <!-- Date strip -->
            <div class="flex gap-2 overflow-x-auto pb-1">
              <button
                v-for="d in distinctDates"
                :key="d"
                @click="chooseDate(d)"
                class="px-4 py-2.5 rounded-xl border text-xs font-medium shrink-0 transition tabular-nums"
                :class="
                  selectedDate === d
                    ? 'bg-cinnabar-600 text-white border-cinnabar-600 shadow-sm'
                    : 'bg-ivory-50 text-ink-800 border-ivory-300 hover:border-cinnabar-400'
                "
              >
                {{ d }}
              </button>
            </div>

            <!-- Time slots -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                v-for="slot in slotsForDate"
                :key="slot.slotId"
                type="button"
                @click="selectedSlotId = slot.slotId"
                class="text-left p-4 rounded-xl border-2 transition"
                :class="
                  selectedSlotId === slot.slotId
                    ? 'border-cinnabar-600 bg-cinnabar-50/40 shadow-sm'
                    : 'border-ivory-200 bg-ivory-50/60 hover:border-ivory-300'
                "
              >
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-sm text-ink-900">{{ slot.timeSlotLabel }}</span>
                  <span
                    class="text-[11px] px-2 py-0.5 rounded-full font-medium"
                    :class="slot.bookable ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'"
                  >
                    {{ slot.bookable ? '可预约' : '已售罄/未开售' }}
                  </span>
                </div>

                <div class="mt-3 flex items-baseline justify-between">
                  <span class="text-xl font-bold text-cinnabar-600 tabular-nums">
                    {{ Number(slot.price) === 0 ? '免费' : `¥${Number(slot.price).toFixed(2)}` }}
                  </span>
                  <span class="text-xs text-slate-600 tabular-nums">
                    余票 <strong class="text-ink-900">{{ slot.availableStock }}</strong> / {{ slot.totalStock }}
                  </span>
                </div>

                <div class="mt-2.5 h-1.5 w-full bg-ivory-200 rounded-full overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all"
                    :class="stockPercent(slot) > 25 ? 'bg-emerald-500' : 'bg-amber-500'"
                    :style="{ width: `${stockPercent(slot)}%` }"
                  ></div>
                </div>
                <div class="mt-2 text-[11px] text-slate-400">场次 ID: #{{ slot.slotId }}</div>
              </button>
            </div>
          </template>
        </div>

        <!-- Right: Visitor & Submit -->
        <div class="lg:col-span-5 bg-white rounded-2xl border border-ivory-300 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="font-serif text-lg font-bold text-ink-900 flex items-center gap-1.5">
                <Users class="w-4 h-4 text-cinnabar-600" />
                第二步：选择实名出行人
              </h2>
              <button
                v-if="auth.isAuthenticated"
                type="button"
                @click="showAddVisitor = true"
                class="inline-flex items-center gap-1 text-xs font-medium text-cinnabar-600 hover:text-cinnabar-700"
              >
                <Plus class="w-3.5 h-3.5" />
                新增出行人
              </button>
            </div>

            <div v-if="!auth.isAuthenticated" class="p-5 rounded-xl bg-ivory-100 text-center text-sm text-slate-600">
              <p>实名预约需先登录您的脉票账号</p>
              <RouterLink
                :to="{ name: 'login', query: { redirect: route.fullPath } }"
                class="mt-3 inline-block px-4 py-2 rounded-lg bg-cinnabar-600 text-white text-xs font-semibold hover:bg-cinnabar-700"
              >
                前往登录（支持内置演示账号）
              </RouterLink>
            </div>

            <div v-else-if="visitors.length === 0" class="p-5 rounded-xl bg-ivory-100 text-center text-xs text-slate-600">
              暂无常用出行人，请点击右上角「新增出行人」绑定实名证件。
            </div>

            <div v-else class="space-y-2.5">
              <label
                v-for="v in visitors"
                :key="v.id"
                class="flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition"
                :class="
                  selectedVisitorId === v.id
                    ? 'border-cinnabar-600 bg-cinnabar-50/40'
                    : 'border-ivory-200 hover:border-ivory-300'
                "
              >
                <div class="flex items-center gap-3">
                  <input
                    v-model="selectedVisitorId"
                    :value="v.id"
                    type="radio"
                    class="accent-cinnabar-600"
                  />
                  <div>
                    <div class="text-sm font-semibold text-ink-900 flex items-center gap-1.5">
                      {{ v.realName }}
                      <span v-if="v.default" class="text-[10px] px-1.5 py-0.5 rounded bg-ivory-200 text-slate-600">默认</span>
                    </div>
                    <div class="text-xs text-slate-500 tabular-nums mt-0.5">{{ v.idCardMasked }}</div>
                  </div>
                </div>
              </label>
            </div>
          </div>

          <div class="pt-4 border-t border-ivory-200 space-y-3">
            <div class="flex items-center justify-between text-sm">
              <span class="text-slate-600">应付金额</span>
              <span class="text-2xl font-bold text-cinnabar-600 tabular-nums">
                {{ selectedSlot ? `¥${Number(selectedSlot.price).toFixed(2)}` : '--' }}
              </span>
            </div>
            <button
              type="button"
              :disabled="booking || !selectedSlot?.bookable"
              @click="handleSeckill"
              class="w-full py-3.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 disabled:bg-slate-300 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2"
            >
              <Zap class="w-4 h-4" />
              {{ booking ? '正在抢占名额...' : '立即实名抢票' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Visitor Reviews & Comment Section -->
      <SpotCommentSection :spot-id="spot.id" @stats-changed="handleCommentStatsChanged" />
    </div>

    <!-- Quick Add Visitor Modal -->
    <div v-if="showAddVisitor" class="fixed inset-0 z-40 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ivory-300">
        <h3 class="font-serif text-lg font-bold text-ink-900 mb-4">新增实名出行人</h3>
        <form @submit.prevent="handleAddVisitor" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-600 mb-1">真实姓名 *</label>
            <input v-model="visitorForm.realName" required class="w-full px-3.5 py-2 rounded-xl border border-ivory-300 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">18 位身份证号 *</label>
            <input v-model="visitorForm.idCard" required placeholder="例如 110101199805121234" class="w-full px-3.5 py-2 rounded-xl border border-ivory-300 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">手机号</label>
            <input v-model="visitorForm.phone" placeholder="选填" class="w-full px-3.5 py-2 rounded-xl border border-ivory-300 text-sm" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" @click="showAddVisitor = false" class="px-4 py-2 text-sm rounded-xl border border-ivory-300 text-slate-600">
              取消
            </button>
            <button type="submit" :disabled="addingVisitor" class="px-4 py-2 text-sm rounded-xl bg-cinnabar-600 text-white font-medium">
              {{ addingVisitor ? '保存中...' : '确认添加' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Async Queuing Poll Modal -->
    <div v-if="queueModalOpen" class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl border border-ivory-300">
        <div class="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center" :class="queueStatus === 'UNPAID' ? 'bg-emerald-100 text-emerald-600' : 'bg-cinnabar-50 text-cinnabar-600'">
          <CheckCircle2 v-if="queueStatus === 'UNPAID'" class="w-7 h-7" />
          <Loader2 v-else class="w-7 h-7 animate-spin" />
        </div>
        <h3 class="font-serif text-lg font-bold text-ink-900">
          {{ queueStatus === 'UNPAID' ? '锁定票源成功！' : '抢票排队受理中' }}
        </h3>
        <p class="text-xs text-slate-500 mt-1 tabular-nums">订单号：{{ queueOrderNo }}</p>
        <p class="text-sm text-slate-700 mt-3">{{ queueMessage }}</p>
        <div class="mt-5 flex justify-center gap-2">
          <button
            v-if="queueStatus !== 'UNPAID'"
            @click="() => { stopPolling(); queueModalOpen = false; router.push('/orders') }"
            class="px-4 py-2 rounded-xl border border-ivory-300 text-xs font-medium text-slate-700 hover:bg-ivory-100"
          >
            前往我的订单查看
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
