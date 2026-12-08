<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { Ticket, Compass, ShieldCheck, LogOut, LogIn } from 'lucide-vue-next'

const auth = useAuthStore()
const router = useRouter()

function handleLogout() {
  auth.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-ivory-100">
    <!-- Minimalist Top Header (2 core tourist entries + admin ops for ADMIN) -->
    <header class="sticky top-0 z-30 bg-ivory-50/95 backdrop-blur-md border-b border-ivory-300">
      <div class="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <RouterLink to="/" class="flex items-center gap-2.5 group shrink-0">
          <div class="w-9 h-9 rounded-xl bg-cinnabar-600 text-white flex items-center justify-center shadow-sm group-hover:bg-cinnabar-700 transition shrink-0">
            <Ticket class="w-5 h-5" />
          </div>
          <div class="whitespace-nowrap">
            <div class="font-serif text-base sm:text-lg font-bold tracking-wide text-ink-900 leading-tight">
              脉票 <span class="font-sans text-xs font-medium text-cinnabar-600 ml-0.5 hidden sm:inline">PulseTicket</span>
            </div>
            <div class="text-[11px] text-slate-500 hidden lg:block">高并发 3D 虚拟文旅票务平台</div>
          </div>
        </RouterLink>

        <nav class="flex items-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-medium shrink-0">
          <RouterLink
            to="/"
            class="px-2.5 sm:px-3.5 py-2 rounded-lg text-slate-700 hover:bg-ivory-200 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            exact-active-class="bg-cinnabar-50 text-cinnabar-700 font-semibold"
          >
            <Compass class="w-4 h-4 shrink-0" />
            <span>景区大厅</span>
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/orders"
            class="px-2.5 sm:px-3.5 py-2 rounded-lg text-slate-700 hover:bg-ivory-200 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            active-class="bg-cinnabar-50 text-cinnabar-700 font-semibold"
          >
            <Ticket class="w-4 h-4 shrink-0" />
            <span>我的门票</span>
          </RouterLink>
          <RouterLink
            v-if="auth.isAdmin"
            to="/admin"
            class="ml-0.5 sm:ml-1 px-2.5 sm:px-3.5 py-2 rounded-lg bg-ink-800 text-ivory-50 hover:bg-ink-900 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ShieldCheck class="w-4 h-4 text-amber-300 shrink-0" />
            <span>运营后台</span>
          </RouterLink>
        </nav>

        <div class="flex items-center gap-2 sm:gap-3 shrink-0">
          <template v-if="auth.isAuthenticated && auth.user">
            <div class="hidden md:flex flex-col items-end whitespace-nowrap">
              <span class="text-sm font-medium text-ink-900 leading-tight">{{ auth.user.nickname || auth.user.username }}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-ivory-200 text-slate-600 mt-0.5">{{ auth.user.role }}</span>
            </div>
            <button
              @click="handleLogout"
              class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-ivory-300 text-slate-700 hover:bg-ivory-200 transition whitespace-nowrap shrink-0"
            >
              <LogOut class="w-4 h-4 shrink-0" />
              <span class="hidden sm:inline">退出</span>
            </button>
          </template>
          <RouterLink
            v-else
            to="/login"
            class="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-cinnabar-600 text-white hover:bg-cinnabar-700 shadow-sm transition whitespace-nowrap shrink-0"
          >
            <LogIn class="w-4 h-4 shrink-0" />
            <span>登录 / 注册</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <!-- Main View -->
    <main class="flex-1">
      <RouterView />
    </main>

    <!-- Clean Consumer Footer -->
    <footer class="border-t border-ivory-300 bg-ivory-50 py-6 text-center text-xs text-slate-500">
      <div class="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>© 2026 脉票 PulseTicket · 高并发 3D 虚拟文旅票务平台</span>
        <span>限量数字门票 · 账号直购不限时段 · Web3D 沉浸展馆漫游</span>
      </div>
    </footer>
  </div>
</template>
