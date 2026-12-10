<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getErrorMessage, spotApi } from '@/api'
import { useSpotLike } from '@/composables/useSpotLike'
import { useToastStore } from '@/stores/toast'
import { formatPrice, isFreeAmount } from '@/utils/formatters'
import { getSpotCuratorialMeta, resolveSpotCover } from '@/utils/spotVisuals'
import type { SpotDetailVO } from '@/types/spot'
import {
  ArrowRight,
  Compass,
  Heart,
  MapPin,
  MessageSquare,
  Search,
  Sparkles,
  Star,
  X
} from 'lucide-vue-next'

const toast = useToastStore()
const { toggleSpotLike } = useSpotLike()

const allSpots = ref<SpotDetailVO[]>([])
const spots = ref<SpotDetailVO[]>([])
const brokenCovers = ref<Record<number, boolean>>({})
const loading = ref(true)
const selectedCity = ref('')
const keyword = ref('')
const only3D = ref(false)

interface QuickTourEntry {
  id: number
  name: string
  sealChar: string
  cover: string
  hasValidTicket?: boolean
}

const DEFAULT_QUICK_TOURS: QuickTourEntry[] = [
  { id: 1, name: '故宫博物院', sealChar: '宫', cover: '/covers/palace-3d.jpg' },
  { id: 4, name: '三星堆博物馆', sealChar: '蜀', cover: '/covers/sanxingdui-relics.jpg' }
]

const quickTourEntries = computed<QuickTourEntry[]>(() => {
  const list = allSpots.value.filter((s) => s.virtualTourEnabled)
  if (list.length === 0) return DEFAULT_QUICK_TOURS
  return list.map((s) => {
    const meta = getSpotCuratorialMeta(s)
    return {
      id: s.id,
      name: s.name,
      sealChar: meta.sealChar,
      cover: meta.localCover || s.coverUrl || '/covers/palace-3d.jpg',
      hasValidTicket: s.hasValidTicket
    }
  })
})

const cities = computed<string[]>(() => {
  const unique = Array.from(new Set(allSpots.value.map((s) => s.city).filter(Boolean)))
  return ['', ...(unique.length > 0 ? unique : ['北京', '南京', '成都'])]
})

const displayedSpots = computed(() =>
  only3D.value ? spots.value.filter((s) => Boolean(s.virtualTourEnabled)) : spots.value
)

const hasActiveFilter = computed(
  () => Boolean(selectedCity.value || keyword.value.trim() || only3D.value)
)

async function fetchSpots(isInitial = false) {
  loading.value = true
  try {
    const list = await spotApi.list({
      city: selectedCity.value || undefined,
      keyword: keyword.value.trim() || undefined
    })
    spots.value = list
    if (isInitial || (!selectedCity.value && !keyword.value.trim())) {
      allSpots.value = list
    }
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '加载场馆名录失败'))
  } finally {
    loading.value = false
  }
}

function selectCity(city: string) {
  selectedCity.value = city
  fetchSpots()
}

function clearFilters() {
  selectedCity.value = ''
  keyword.value = ''
  only3D.value = false
  fetchSpots()
}

onMounted(() => fetchSpots(true))
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-6">
    <!-- Compact Curatorial Header + Lightweight 3D Quick Access (Zero Repetition, Above-the-Fold Cards) -->
    <section class="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-ivory-300/90 animate-fade-up">
      <div class="space-y-2 max-w-2xl">
        <div class="inline-flex items-center gap-2">
          <span class="h-px w-6 bg-gilt-500"></span>
          <span class="editorial-kicker">博境 · 2026 数字文博常设展</span>
        </div>
        <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink-900 tracking-[0.04em] leading-snug">
          方寸一票，步入高精 3D 文博殿堂
        </h1>
        <p class="text-xs sm:text-sm text-ink-600 leading-relaxed">
          本人账号限量申领数字通票，不限游览日期与场次，支持随时自助退票与 Web3D 虚拟展馆漫游。
        </p>
      </div>

      <!-- Compact 3D Featured Shortcuts -->
      <div class="flex flex-col items-start lg:items-end gap-2 shrink-0">
        <span class="inline-flex items-center gap-1.5 text-[11px] font-medium text-gilt-600 tracking-wide">
          <Sparkles class="w-3.5 h-3.5" />
          3D 实景已开放 · 快捷直达
        </span>
        <div class="flex flex-wrap items-center gap-2">
          <RouterLink
            v-for="item in quickTourEntries"
            :key="item.id"
            :to="
              item.hasValidTicket
                ? { path: `/spots/${item.id}/virtual-tour`, query: { from: '/' } }
                : `/spots/${item.id}`
            "
            class="group inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-xl bg-ivory-50 border border-ivory-300 hover:border-cinnabar-600/60 shadow-sm transition"
          >
            <img
              :src="item.cover"
              :alt="item.name"
              class="w-10 h-7 rounded-lg object-cover shrink-0 bg-ink-900"
            />
            <div class="leading-tight">
              <div class="font-serif text-xs font-bold text-ink-900 group-hover:text-cinnabar-600 transition">
                {{ item.name }}
              </div>
              <div class="text-[10px] text-ink-500">
                {{ item.hasValidTicket ? '已持票 · 进 3D' : '预约观展' }}
              </div>
            </div>
            <ArrowRight class="w-3.5 h-3.5 text-ink-400 group-hover:text-cinnabar-600 group-hover:translate-x-0.5 transition" />
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- Unified Search + City Filter Toolbar (Directly Above Catalogue) -->
    <section class="xuan-card rounded-2xl p-3 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <!-- City Pills & 3D Filter -->
      <div class="flex items-center gap-1.5 flex-wrap">
        <button
          v-for="city in cities"
          :key="city || 'ALL'"
          type="button"
          @click="selectCity(city)"
          class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition border"
          :class="
            selectedCity === city
              ? 'bg-ink-900 text-ivory-50 border-ink-900'
              : 'bg-ivory-100/70 text-ink-600 border-ivory-300/80 hover:border-ink-500 hover:text-ink-900'
          "
        >
          {{ city || '全部城市' }}
        </button>

        <span class="hidden sm:inline-block h-4 w-px bg-ivory-300 mx-1"></span>

        <button
          type="button"
          @click="only3D = !only3D"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition border"
          :class="
            only3D
              ? 'bg-gilt-100 text-gilt-600 border-gilt-300 font-semibold'
              : 'bg-ivory-100/70 text-ink-600 border-ivory-300/80 hover:border-gilt-500 hover:text-gilt-600'
          "
        >
          <Compass class="w-3.5 h-3.5" />
          仅看 3D 实景
        </button>
      </div>

      <!-- Inline Search Box & Count -->
      <div class="flex items-center gap-2.5 w-full lg:w-auto">
        <form
          @submit.prevent="fetchSpots()"
          class="flex-1 lg:w-72 flex items-center bg-ivory-100/80 border border-ivory-300 focus-within:border-cinnabar-600/70 focus-within:bg-ivory-50 rounded-xl p-1 transition"
        >
          <Search class="w-3.5 h-3.5 text-ink-400 ml-2.5 shrink-0" />
          <input
            v-model="keyword"
            type="text"
            placeholder="搜索场馆名称，如故宫、三星堆..."
            class="w-full px-2.5 py-1.5 bg-transparent text-xs text-ink-900 placeholder:text-ink-400 focus:outline-none"
          />
          <button
            v-if="keyword"
            type="button"
            @click="keyword = ''; fetchSpots()"
            class="p-1 text-ink-400 hover:text-ink-800 transition"
            aria-label="清空搜索"
          >
            <X class="w-3.5 h-3.5" />
          </button>
          <button
            type="submit"
            class="px-3 py-1.5 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-ivory-50 text-xs font-medium transition shrink-0"
          >
            检索
          </button>
        </form>

        <span class="hidden sm:inline-block text-[11px] font-mono text-ink-400 tabular-nums whitespace-nowrap">
          {{ String(displayedSpots.length).padStart(2, '0') }} 馆
        </span>
      </div>
    </section>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-7">
      <div
        v-for="n in 4"
        :key="n"
        class="bg-ivory-50 rounded-2xl h-[370px] border border-ivory-300 animate-pulse"
      ></div>
    </div>

    <!-- Empty State -->
    <div
      v-else-if="displayedSpots.length === 0"
      class="xuan-card rounded-2xl p-14 text-center space-y-3"
    >
      <div class="w-11 h-11 rounded-lg seal-outline mx-auto text-base">空</div>
      <div class="font-serif text-lg font-bold text-ink-900">暂未检索到符合条件的文博场馆</div>
      <p class="text-xs text-ink-500">可尝试切换城市、取消筛选或清空关键词后浏览全部开放场馆。</p>
      <button
        v-if="hasActiveFilter"
        type="button"
        @click="clearFilters"
        class="mt-2 inline-flex items-center px-4 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-cinnabar-600 text-xs font-medium text-ink-800 transition"
      >
        重置全部筛选
      </button>
    </div>

    <!-- 2x2 Museum Gallery Grid (Above the fold, split navigation actions) -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-7">
      <article
        v-for="(spot, index) in displayedSpots"
        :key="spot.id"
        class="group xuan-card rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-curatorial-lg hover:border-ivory-400 flex flex-col animate-fade-up"
        :style="{ animationDelay: `${index * 50}ms` }"
      >
        <!-- Artwork Frame -> Always navigates to Spot Detail -->
        <RouterLink
          :to="`/spots/${spot.id}`"
          class="block relative aspect-[16/9] overflow-hidden bg-gradient-to-br"
          :class="getSpotCuratorialMeta(spot).fallbackGradient"
        >
          <img
            v-if="resolveSpotCover(spot, brokenCovers[spot.id])"
            :src="resolveSpotCover(spot, brokenCovers[spot.id])!"
            :alt="spot.name"
            @error="brokenCovers[spot.id] = true"
            class="w-full h-full object-cover transition duration-700 group-hover:scale-[1.04]"
          />

          <!-- Curatorial Seal Fallback Plate -->
          <div v-else class="w-full h-full relative flex flex-col items-center justify-center p-6 text-center">
            <div class="absolute inset-4 border border-gilt-300/25 rounded-lg pointer-events-none"></div>
            <div class="w-12 h-12 rounded-lg seal-mark text-xl shadow-lg mb-2.5">
              {{ getSpotCuratorialMeta(spot).sealChar }}
            </div>
            <div class="font-serif text-xl font-bold text-ivory-50 tracking-[0.16em]">
              {{ spot.name }}
            </div>
            <div class="text-[11px] text-gilt-200/80 tracking-[0.18em] mt-1.5">
              {{ getSpotCuratorialMeta(spot).eraTag }}
            </div>
          </div>

          <div class="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink-950/55 to-transparent pointer-events-none"></div>

          <!-- Top-Left Single Mode Badge -->
          <div class="absolute top-3 left-3">
            <span
              v-if="spot.virtualTourEnabled"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ink-950/80 backdrop-blur-md border border-gilt-300/35 text-[11px] font-medium text-gilt-100 shadow"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-gilt-300"></span>
              3D 实景已开放
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ink-950/65 backdrop-blur-md border border-white/15 text-[11px] text-ivory-200"
            >
              3D 展馆筹备中
            </span>
          </div>

          <!-- Top-Right Held Pass Badge -->
          <div v-if="spot.hasValidTicket" class="absolute top-3 right-3">
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-bronze-700/90 backdrop-blur-md text-ivory-50 text-[11px] font-medium shadow">
              已持通票
            </span>
          </div>
        </RouterLink>

        <!-- Exhibition Placard Body -->
        <div class="p-5 flex-1 flex flex-col">
          <!-- Plate No · City · Stock -->
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-2 text-ink-500">
              <span class="font-mono font-semibold tracking-wider text-gilt-600">
                {{ getSpotCuratorialMeta(spot).plateNo }}
              </span>
              <span class="text-ivory-400">·</span>
              <span class="inline-flex items-center gap-1 text-ink-700 font-medium">
                <MapPin class="w-3 h-3 text-cinnabar-600" />
                {{ spot.city }}
              </span>
            </div>

            <span
              class="text-[11px] font-medium tabular-nums"
              :class="(spot.availableStock ?? 0) > 0 ? 'text-bronze-700' : 'text-ink-400'"
            >
              {{ (spot.availableStock ?? 0) > 0 ? `余票 ${spot.availableStock} 张` : '本期已售罄' }}
            </span>
          </div>

          <!-- Title & Summary Link -> Spot Detail -->
          <RouterLink :to="`/spots/${spot.id}`" class="block mt-2 group/title">
            <h2 class="font-serif text-xl font-bold text-ink-900 group-hover/title:text-cinnabar-600 transition tracking-wide">
              {{ spot.name }}
            </h2>
            <div class="text-[11px] text-gilt-600 font-medium mt-0.5">
              {{ getSpotCuratorialMeta(spot).eraTag }}
            </div>
            <p class="mt-2.5 text-xs sm:text-sm text-ink-600 line-clamp-2 leading-relaxed">
              {{ spot.summary }}
            </p>
          </RouterLink>

          <!-- Social & Rating Quiet Bar -->
          <div class="mt-3.5 flex items-center gap-3 text-xs text-ink-500">
            <button
              type="button"
              @click="toggleSpotLike(spot)"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition"
              :class="
                spot.likedByMe
                  ? 'bg-cinnabar-50 border-cinnabar-200 text-cinnabar-600 font-semibold'
                  : 'bg-ivory-100/80 border-ivory-300/80 text-ink-600 hover:border-cinnabar-200 hover:text-cinnabar-600'
              "
              title="赞赏场馆"
            >
              <Heart class="w-3.5 h-3.5" :class="{ 'fill-cinnabar-600': spot.likedByMe }" />
              <span class="tabular-nums">{{ spot.likeCount }}</span>
            </button>

            <RouterLink
              :to="`/spots/${spot.id}#spot-comments`"
              class="inline-flex items-center gap-1 hover:text-ink-900 transition tabular-nums"
            >
              <MessageSquare class="w-3.5 h-3.5 text-ink-400" />
              {{ spot.commentCount }} 条笔记
            </RouterLink>

            <span
              v-if="spot.avgRating !== null"
              class="inline-flex items-center gap-0.5 text-gilt-600 font-semibold tabular-nums ml-auto"
            >
              <Star class="w-3.5 h-3.5 fill-gilt-500 text-gilt-500" />
              {{ spot.avgRating.toFixed(1) }}
            </span>
          </div>

          <!-- Footer Price + Clear Split Actions -->
          <div class="mt-4 pt-3.5 border-t border-ivory-200 flex items-center justify-between gap-3">
            <div class="flex items-baseline gap-1">
              <span
                v-if="isFreeAmount(spot.basePrice)"
                class="font-serif text-lg font-bold text-bronze-700"
              >
                免费申领
              </span>
              <template v-else>
                <span class="font-serif text-xl font-bold text-cinnabar-600 tabular-nums">
                  {{ formatPrice(spot.basePrice) }}
                </span>
                <span class="text-[11px] text-ink-400">/通票</span>
              </template>
            </div>

            <!-- Action Buttons: What you read is exactly where you go -->
            <div class="flex items-center gap-2 shrink-0">
              <template v-if="spot.hasValidTicket && spot.virtualTourEnabled">
                <RouterLink
                  :to="`/spots/${spot.id}`"
                  class="px-3 py-1.5 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-ink-500 text-ink-700 text-xs font-medium transition"
                >
                  详情
                </RouterLink>
                <RouterLink
                  :to="{ path: `/spots/${spot.id}/virtual-tour`, query: { from: '/' } }"
                  class="px-3.5 py-1.5 rounded-lg bg-ink-900 hover:bg-cinnabar-600 text-gilt-100 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  <Compass class="w-3.5 h-3.5 text-gilt-300" />
                  步入 3D 展馆
                </RouterLink>
              </template>

              <RouterLink
                v-else
                :to="`/spots/${spot.id}`"
                class="px-3.5 py-1.5 rounded-lg bg-ivory-100 hover:bg-cinnabar-600 border border-ivory-300 hover:border-cinnabar-600 text-ink-800 hover:text-ivory-50 text-xs font-semibold inline-flex items-center gap-1 transition"
              >
                <span>{{ spot.hasValidTicket ? '已持票 · 看详情' : '品鉴与预约' }}</span>
                <ArrowRight class="w-3.5 h-3.5" />
              </RouterLink>
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
