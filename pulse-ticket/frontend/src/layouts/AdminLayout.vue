<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { Activity, ArrowLeft, Building2, LogOut } from 'lucide-vue-next'

const auth = useAuthStore()
const router = useRouter()

const navItems = [
  { to: '/admin', label: '监控与一致性', icon: Activity, exact: true },
  { to: '/admin/spots', label: '景点放票管理', icon: Building2, exact: false }
]

function handleLogout() {
  auth.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen flex flex-col lg:flex-row bg-ivory-100 text-ink-900">
    <!-- Compact Top Bar for Mobile & Medium Screens (< lg) -->
    <header class="lg:hidden sticky top-0 z-30 bg-ink-950 text-ivory-100 border-b border-ink-800">
      <div class="px-4 h-14 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 shrink-0">
          <div class="w-7 h-7 rounded seal-mark text-xs">境</div>
          <span class="font-serif font-bold text-sm text-ivory-50 whitespace-nowrap tracking-wider">博境运营台</span>
        </div>

        <nav class="flex items-center gap-1.5 text-xs overflow-x-auto">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :exact-active-class="item.exact ? 'bg-cinnabar-600 text-ivory-50 font-semibold' : undefined"
            :active-class="!item.exact ? 'bg-cinnabar-600 text-ivory-50 font-semibold' : undefined"
            class="px-3 py-1.5 rounded-lg text-ivory-300 hover:bg-ink-800 hover:text-ivory-50 transition whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <component :is="item.icon" class="w-3.5 h-3.5" />
            {{ item.label }}
          </RouterLink>
        </nav>

        <div class="flex items-center gap-1.5 shrink-0">
          <RouterLink
            to="/"
            title="返回展馆大厅"
            class="p-1.5 rounded-lg text-ivory-300 hover:bg-ink-800 hover:text-ivory-50 transition"
          >
            <ArrowLeft class="w-4 h-4" />
          </RouterLink>
          <button
            type="button"
            @click="handleLogout"
            title="退出登录"
            class="p-1.5 rounded-lg text-cinnabar-200 hover:bg-cinnabar-800/40 transition"
          >
            <LogOut class="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>

    <!-- Desktop Sidebar (>= lg) -->
    <aside class="hidden lg:flex w-60 shrink-0 bg-ink-950 text-ivory-200 flex-col border-r border-ink-800">
      <div class="h-16 px-5 flex items-center gap-3 border-b border-ink-800/90">
        <div class="w-8 h-8 rounded-md seal-mark text-base shrink-0">境</div>
        <div class="min-w-0">
          <div class="font-serif font-bold text-ivory-50 tracking-[0.12em] leading-tight truncate">博境运营台</div>
          <div class="text-[10px] tracking-[0.18em] uppercase text-gilt-300/80 mt-0.5">PulseTicket Ops</div>
        </div>
      </div>

      <nav class="flex-1 p-3.5 space-y-1.5 text-sm">
        <div class="px-3 pt-2 pb-1 text-[10px] tracking-[0.2em] uppercase text-ink-400">核心模块</div>
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :exact-active-class="item.exact ? 'bg-cinnabar-600 text-ivory-50 font-medium shadow-sm' : undefined"
          :active-class="!item.exact ? 'bg-cinnabar-600 text-ivory-50 font-medium shadow-sm' : undefined"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-ivory-300 hover:bg-ink-800 hover:text-ivory-50 transition whitespace-nowrap"
        >
          <component :is="item.icon" class="w-4 h-4 shrink-0" />
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="p-3.5 border-t border-ink-800 space-y-2">
        <div class="px-3.5 py-2.5 rounded-xl bg-ink-900 border border-ink-800 text-xs">
          <div class="text-ivory-50 font-medium">{{ auth.user?.nickname || auth.user?.username }}</div>
          <div class="text-gilt-300/80 text-[11px] mt-0.5">策展管理员 · {{ auth.user?.role }}</div>
        </div>
        <RouterLink
          to="/"
          class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-ivory-300 hover:bg-ink-800 hover:text-ivory-50 transition"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          返回展馆大厅
        </RouterLink>
        <button
          type="button"
          @click="handleLogout"
          class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-cinnabar-200 hover:bg-cinnabar-800/35 transition"
        >
          <LogOut class="w-3.5 h-3.5" />
          退出登录
        </button>
      </div>
    </aside>

    <!-- Main Content -->
    <div class="flex-1 flex flex-col min-w-0">
      <main class="flex-1 p-5 sm:p-7 lg:p-8 max-w-6xl w-full mx-auto">
        <RouterView />
      </main>
    </div>
  </div>
</template>
