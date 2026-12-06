<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { spotApi, spotInteractionApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { SpotDetailVO } from '@/types/api'
import { Search, MapPin, Clock, CalendarOff, ArrowRight, ShieldCheck, Heart, MessageSquare, Star, Compass } from 'lucide-vue-next'

const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()
const spots = ref<SpotDetailVO[]>([])
const brokenCovers = ref<Record<number, boolean>>({})
const loading = ref(true)
const selectedCity = ref('')
const keyword = ref('')
const cities = ['', '北京', '南京', '成都']

const weekdayNames: Record<string, string> = {
  '1': '周一',
  '2': '周二',
  '3': '周三',
  '4': '周四',
  '5': '周五',
  '6': '周六',
  '7': '周日'
}

function formatClosedDays(closedDays: string): string {
  if (!closedDays) return '全年开放'
  return (
    closedDays
      .split(',')
      .map((d) => weekdayNames[d.trim()] || `周${d}`)
      .join('、') + '闭馆'
  )
}

async function fetchSpots() {
  loading.value = true
  try {
    spots.value = await spotApi.list({
      city: selectedCity.value || undefined,
      keyword: keyword.value.trim() || undefined
    })
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载景区列表失败')
  } finally {
    loading.value = false
  }
}

function selectCity(city: string) {
  selectedCity.value = city
  fetchSpots()
}

async function handleQuickLike(spot: SpotDetailVO) {
  if (!auth.isAuthenticated) {
    toast.info('请先登录后为心仪景点点赞')
    router.push('/login')
    return
  }
  const prevLiked = spot.likedByMe
  const prevCount = spot.likeCount
  spot.likedByMe = !prevLiked
  spot.likeCount = Math.max(0, prevCount + (spot.likedByMe ? 1 : -1))
  try {
    const res = await spotInteractionApi.toggleSpotLike(spot.id)
    spot.likedByMe = res.liked
    spot.likeCount = res.likeCount
  } catch (e: unknown) {
    spot.likedByMe = prevLiked
    spot.likeCount = prevCount
    toast.error(e instanceof Error ? e.message : '点赞失败')
  }
}

onMounted(fetchSpots)
</script>

<template>
  <div>
    <!-- Hero Banner -->
    <section class="relative bg-gradient-to-br from-ink-900 via-ink-800 to-cinnabar-700 text-white overflow-hidden">
      <div class="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top_right,#FDE68A,transparent_50%)]"></div>
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 relative">
        <div class="max-w-2xl">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-amber-200 mb-4">
            <ShieldCheck class="w-3.5 h-3.5" />
            实名制分时放票 · Redis 双 Lua 零超卖保障 · 15 分钟自动释放余票
          </div>
          <h1 class="font-serif text-3xl sm:text-4xl font-bold tracking-wide leading-tight">
            热门文博场馆，从容实名预约
          </h1>
          <p class="mt-3 text-slate-200 text-sm sm:text-base leading-relaxed">
            汇集故宫博物院、中国国家博物馆、南京博物院、三星堆等热门文博景区，支持提前选择实名出行人、秒级抢票排队、电子二维码扫码入园。
          </p>

          <!-- Search Box -->
          <form @submit.prevent="fetchSpots" class="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-xl">
            <div class="relative flex-1">
              <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="keyword"
                type="text"
                placeholder="搜索博物馆或景区名称，如“故宫”、“三星堆”..."
                class="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-ink-900 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300 shadow"
              />
            </div>
            <button
              type="submit"
              class="px-6 py-3 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-500 text-white text-sm font-semibold shadow transition shrink-0"
            >
              搜索景区
            </button>
          </form>
        </div>
      </div>
    </section>

    <!-- Filter & Grid -->
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs font-medium text-slate-500 mr-1">热门城市：</span>
          <button
            v-for="city in cities"
            :key="city || 'ALL'"
            @click="selectCity(city)"
            class="px-3.5 py-1.5 rounded-full text-sm transition border"
            :class="
              selectedCity === city
                ? 'bg-ink-900 text-white border-ink-900 font-medium'
                : 'bg-white text-slate-700 border-ivory-300 hover:border-cinnabar-500'
            "
          >
            {{ city || '全部城市' }}
          </button>
        </div>
        <span class="text-xs text-slate-500">共 {{ spots.length }} 个开放预约场馆</span>
      </div>

      <!-- Loading Skeleton -->
      <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div v-for="n in 4" :key="n" class="bg-white rounded-2xl h-80 border border-ivory-300 animate-pulse"></div>
      </div>

      <!-- Empty -->
      <div
        v-else-if="spots.length === 0"
        class="bg-white rounded-2xl border border-ivory-300 p-12 text-center text-slate-500"
      >
        暂无符合条件的开放景区，请更换筛选条件重试。
      </div>

      <!-- Spot Cards -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <RouterLink
          v-for="spot in spots"
          :key="spot.id"
          :to="`/spots/${spot.id}`"
          class="group bg-white rounded-2xl border border-ivory-300 overflow-hidden shadow-sm hover:shadow-md hover:border-cinnabar-500/50 transition flex flex-col"
        >
          <div class="relative h-44 bg-gradient-to-br from-ink-900 via-ink-800 to-cinnabar-700 overflow-hidden">
            <img
              v-if="spot.coverUrl && !brokenCovers[spot.id]"
              :src="spot.coverUrl"
              :alt="spot.name"
              @error="brokenCovers[spot.id] = true"
              class="w-full h-full object-cover group-hover:scale-105 transition duration-500"
            />
            <div v-else class="w-full h-full flex items-center justify-center font-serif text-2xl font-bold text-amber-100/90 tracking-widest">
              {{ spot.name }}
            </div>
            <div class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-ink-900/75 backdrop-blur text-white text-xs font-medium">
              {{ spot.city }}
            </div>
            <div
              v-if="spot.virtualTourEnabled"
              class="absolute bottom-3 left-3 px-2.5 py-0.5 rounded-full bg-amber-400/95 text-ink-900 text-[11px] font-bold flex items-center gap-1 shadow"
            >
              <Compass class="w-3 h-3" />
              支持 3D 实景漫游
            </div>
            <div
              class="absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur flex items-center gap-1"
              :class="spot.closedDays ? 'bg-amber-50/90 text-amber-900' : 'bg-emerald-50/90 text-emerald-800'"
            >
              <CalendarOff v-if="spot.closedDays" class="w-3 h-3" />
              {{ formatClosedDays(spot.closedDays) }}
            </div>
          </div>

          <div class="p-4 flex-1 flex flex-col">
            <h2 class="font-serif text-lg font-bold text-ink-900 group-hover:text-cinnabar-600 transition">
              {{ spot.name }}
            </h2>
            <p class="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed flex-1">
              {{ spot.summary }}
            </p>

            <div class="mt-3 space-y-1 text-xs text-slate-500">
              <div class="flex items-center gap-1.5">
                <Clock class="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>开放时段：{{ spot.openHours }}</span>
              </div>
              <div class="flex items-center gap-1.5 truncate">
                <MapPin class="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span class="truncate">{{ spot.address }}</span>
              </div>
            </div>

            <!-- Interactive Stats Bar -->
            <div class="mt-3 flex items-center gap-3 text-xs text-slate-500">
              <button
                type="button"
                @click.prevent.stop="handleQuickLike(spot)"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition"
                :class="
                  spot.likedByMe
                    ? 'bg-cinnabar-50 border-cinnabar-200 text-cinnabar-600 font-semibold'
                    : 'bg-ivory-50 border-ivory-200 text-slate-600 hover:border-cinnabar-300 hover:text-cinnabar-600'
                "
                title="点赞景点"
              >
                <Heart class="w-3.5 h-3.5" :class="{ 'fill-cinnabar-600': spot.likedByMe }" />
                <span class="tabular-nums">{{ spot.likeCount }}</span>
              </button>
              <span class="inline-flex items-center gap-1 tabular-nums">
                <MessageSquare class="w-3.5 h-3.5 text-slate-400" />
                {{ spot.commentCount }}
              </span>
              <span v-if="spot.avgRating !== null" class="inline-flex items-center gap-0.5 text-amber-600 font-medium tabular-nums ml-auto">
                <Star class="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                {{ spot.avgRating.toFixed(1) }}
              </span>
            </div>

            <div class="mt-3 pt-3 border-t border-ivory-200 flex items-center justify-between">
              <div>
                <span v-if="Number(spot.basePrice) === 0" class="text-base font-bold text-emerald-700">免费预约</span>
                <span v-else class="text-lg font-bold text-cinnabar-600 tabular-nums">
                  ¥{{ Number(spot.basePrice).toFixed(2) }}
                </span>
                <span class="text-[11px] text-slate-400 ml-1">/人起</span>
              </div>
              <span class="inline-flex items-center gap-1 text-xs font-semibold text-ink-800 group-hover:text-cinnabar-600 transition">
                选择场次
                <ArrowRight class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
              </span>
            </div>
          </div>
        </RouterLink>
      </div>
    </section>
  </div>
</template>
