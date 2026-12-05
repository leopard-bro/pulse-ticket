<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import {
  Activity,
  Building2,
  ScanLine,
  DatabaseZap,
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
  <div class="min-h-screen flex bg-slate-100 text-ink-900">
    <!-- Sidebar -->
    <aside class="w-64 shrink-0 bg-ink-900 text-slate-200 flex flex-col border-r border-slate-800">
      <div class="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800">
        <div class="w-8 h-8 rounded-lg bg-cinnabar-600 flex items-center justify-center text-white">
          <Ticket class="w-4 h-4" />
        </div>
        <div>
          <div class="font-serif font-bold text-white tracking-wide leading-tight">脉票运营监控台</div>
          <div class="text-[11px] text-slate-400">PulseTicket Ops & Gate</div>
        </div>
      </div>

      <nav class="flex-1 p-3 space-y-1 text-sm">
        <RouterLink
          to="/admin"
          exact-active-class="bg-cinnabar-600 text-white font-medium"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <Activity class="w-4 h-4" />
          监控大盘与健康度
        </RouterLink>
        <RouterLink
          v-if="auth.isAdmin"
          to="/admin/spots"
          active-class="bg-cinnabar-600 text-white font-medium"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <Building2 class="w-4 h-4" />
          景区放票与 Redis 预热
        </RouterLink>
        <RouterLink
          to="/admin/gate"
          active-class="bg-cinnabar-600 text-white font-medium"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <ScanLine class="w-4 h-4" />
          闸机检票核销台
        </RouterLink>
        <RouterLink
          v-if="auth.isAdmin"
          to="/admin/monitor"
          active-class="bg-cinnabar-600 text-white font-medium"
          class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <DatabaseZap class="w-4 h-4" />
          库存对账与 Outbox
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
      <main class="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <RouterView />
      </main>
    </div>
  </div>
</template>
