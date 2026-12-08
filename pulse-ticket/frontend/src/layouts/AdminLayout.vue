<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import {
  Activity,
  Building2,
  ArrowLeft,
  LogOut,
  Ticket
} from 'lucide-vue-next'

const auth = useAuthStore()
const router = useRouter()

function handleLogout() {
  auth.logout()
  router.push('/login')
}
</script>

<template>
  <div class="min-h-screen flex flex-col lg:flex-row bg-slate-100 text-ink-900">
    <!-- Compact Top Bar for Mobile & Medium Screens (< lg) -->
    <header class="lg:hidden sticky top-0 z-30 bg-ink-900 text-slate-200 border-b border-slate-800">
      <div class="px-4 h-14 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 shrink-0">
          <div class="w-7 h-7 rounded-lg bg-cinnabar-600 flex items-center justify-center text-white">
            <Ticket class="w-4 h-4" />
          </div>
          <span class="font-serif font-bold text-sm text-white whitespace-nowrap">脉票运营台</span>
        </div>

        <nav class="flex items-center gap-1.5 text-xs overflow-x-auto">
          <RouterLink
            to="/admin"
            exact-active-class="bg-cinnabar-600 text-white font-semibold"
            class="px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <Activity class="w-3.5 h-3.5" />
            监控与一致性
          </RouterLink>
          <RouterLink
            to="/admin/spots"
            active-class="bg-cinnabar-600 text-white font-semibold"
            class="px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <Building2 class="w-3.5 h-3.5" />
            景点放票管理
          </RouterLink>
        </nav>

        <div class="flex items-center gap-1.5 shrink-0">
          <RouterLink
            to="/"
            title="返回游客端"
            class="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
          >
            <ArrowLeft class="w-4 h-4" />
          </RouterLink>
          <button
            @click="handleLogout"
            title="退出登录"
            class="p-1.5 rounded-lg text-red-300 hover:bg-red-950/60 transition"
          >
            <LogOut class="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>

    <!-- Desktop Sidebar (>= lg): Clean 2 Modules -->
    <aside class="hidden lg:flex w-60 shrink-0 bg-ink-900 text-slate-200 flex-col border-r border-slate-800">
      <div class="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800">
        <div class="w-8 h-8 rounded-lg bg-cinnabar-600 flex items-center justify-center text-white shrink-0">
          <Ticket class="w-4 h-4" />
        </div>
        <div class="min-w-0">
          <div class="font-serif font-bold text-white tracking-wide leading-tight truncate">脉票运营后台</div>
          <div class="text-[11px] text-slate-400">PulseTicket Ops Console</div>
        </div>
      </div>

      <nav class="flex-1 p-3 space-y-1 text-sm">
        <RouterLink
          to="/admin"
          exact-active-class="bg-cinnabar-600 text-white font-medium"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition whitespace-nowrap"
        >
          <Activity class="w-4 h-4 shrink-0" />
          监控与一致性
        </RouterLink>
        <RouterLink
          to="/admin/spots"
          active-class="bg-cinnabar-600 text-white font-medium"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition whitespace-nowrap"
        >
          <Building2 class="w-4 h-4 shrink-0" />
          景点放票管理
        </RouterLink>
      </nav>

      <div class="p-3 border-t border-slate-800 space-y-1.5">
        <div class="px-3 py-2 rounded-lg bg-slate-800/70 text-xs">
          <div class="text-white font-medium">{{ auth.user?.nickname || auth.user?.username }}</div>
          <div class="text-slate-400 mt-0.5">角色：{{ auth.user?.role }}</div>
        </div>
        <RouterLink
          to="/"
          class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          返回游客购票端
        </RouterLink>
        <button
          @click="handleLogout"
          class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-red-300 hover:bg-red-950/50 transition"
        >
          <LogOut class="w-3.5 h-3.5" />
          退出登录
        </button>
      </div>
    </aside>

    <!-- Main Content -->
    <div class="flex-1 flex flex-col min-w-0">
      <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <RouterView />
      </main>
    </div>
  </div>
</template>
