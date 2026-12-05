<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { Ticket, Compass, ClipboardList, Users, ShieldCheck, LogOut, LogIn } from 'lucide-vue-next'

const auth = useAuthStore()
const router = useRouter()

function handleLogout() {
  auth.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-ivory-100">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 bg-ivory-50/90 backdrop-blur-md border-b border-ivory-300">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <RouterLink to="/" class="flex items-center gap-2.5 group">
          <div class="w-9 h-9 rounded-xl bg-cinnabar-600 text-white flex items-center justify-center shadow-sm group-hover:bg-cinnabar-700 transition">
            <Ticket class="w-5 h-5" />
          </div>
          <div>
            <div class="font-serif text-lg font-bold tracking-wide text-ink-900 leading-tight">
              脉票 <span class="font-sans text-xs font-medium text-cinnabar-600 ml-0.5">PulseTicket</span>
            </div>
            <div class="text-[11px] text-slate-500 hidden sm:block">文博景区高并发实名分时预约平台</div>
          </div>
        </RouterLink>

        <nav class="hidden md:flex items-center gap-1 text-sm font-medium">
          <RouterLink
            to="/"
            class="px-3.5 py-2 rounded-lg text-slate-700 hover:bg-ivory-200 transition flex items-center gap-1.5"
            exact-active-class="bg-cinnabar-50 text-cinnabar-700 font-semibold"
          >
            <Compass class="w-4 h-4" />
            景区大厅
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/orders"
            class="px-3.5 py-2 rounded-lg text-slate-700 hover:bg-ivory-200 transition flex items-center gap-1.5"
            active-class="bg-cinnabar-50 text-cinnabar-700 font-semibold"
          >
            <ClipboardList class="w-4 h-4" />
            我的订单
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/tickets"
            class="px-3.5 py-2 rounded-lg text-slate-700 hover:bg-ivory-200 transition flex items-center gap-1.5"
            active-class="bg-cinnabar-50 text-cinnabar-700 font-semibold"
          >
            <Ticket class="w-4 h-4" />
            电子票夹
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/visitors"
            class="px-3.5 py-2 rounded-lg text-slate-700 hover:bg-ivory-200 transition flex items-center gap-1.5"
            active-class="bg-cinnabar-50 text-cinnabar-700 font-semibold"
          >
            <Users class="w-4 h-4" />
            实名出行人
          </RouterLink>
          <RouterLink
            v-if="auth.isGateOrAdmin"
            to="/admin"
            class="ml-1 px-3.5 py-2 rounded-lg bg-ink-800 text-ivory-50 hover:bg-ink-900 transition flex items-center gap-1.5"
          >
            <ShieldCheck class="w-4 h-4 text-amber-300" />
            运营/闸机台
          </RouterLink>
        </nav>

        <div class="flex items-center gap-3">
          <template v-if="auth.isAuthenticated && auth.user">
            <div class="hidden sm:flex flex-col items-end">
              <span class="text-sm font-medium text-ink-900">{{ auth.user.nickname || auth.user.username }}</span>
              <span class="text-[11px] px-1.5 py-0.5 rounded bg-ivory-200 text-slate-600">{{ auth.user.role }}</span>
            </div>
            <button
              @click="handleLogout"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-ivory-300 text-slate-700 hover:bg-ivory-200 transition"
            >
              <LogOut class="w-4 h-4" />
              <span class="hidden sm:inline">退出</span>
            </button>
          </template>
          <RouterLink
            v-else
            to="/login"
            class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-cinnabar-600 text-white hover:bg-cinnabar-700 shadow-sm transition"
          >
            <LogIn class="w-4 h-4" />
            登录 / 注册
          </RouterLink>
        </div>
      </div>
    </header>

    <!-- Main View -->
    <main class="flex-1">
      <RouterView />
    </main>

    <!-- Footer -->
    <footer class="border-t border-ivory-300 bg-ivory-50 py-6 text-center text-xs text-slate-500">
      <div class="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>PulseTicket（脉票）· 高并发文博票务实名预约系统（JDK 21 · Spring Boot 3 · Redis Lua · RabbitMQ DLX · Vue 3）</span>
        <span>支持与 TripWeaver 多智能体行程规划系统联动查询余票</span>
      </div>
    </footer>
  </div>
</template>
