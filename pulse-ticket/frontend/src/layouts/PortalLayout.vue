<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { Compass, LogIn, LogOut, ShieldCheck, Ticket } from 'lucide-vue-next'

const auth = useAuthStore()
const router = useRouter()

function handleLogout() {
  auth.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-ivory-100 text-ink-900">
    <!-- Refined Museum Curatorial Header (Unified max-w-6xl Grid) -->
    <header class="sticky top-0 z-30 bg-ivory-50/92 backdrop-blur-md border-b border-ivory-300/90">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
        <!-- Seal Brand Identity: 博境 -->
        <RouterLink to="/" class="flex items-center gap-2.5 group shrink-0">
          <div class="w-8 h-8 rounded-md seal-mark text-base transition-transform duration-300 group-hover:scale-[1.03] shrink-0">
            境
          </div>
          <div class="flex items-center gap-2.5 whitespace-nowrap">
            <span class="font-serif text-lg sm:text-xl font-bold tracking-[0.14em] text-ink-900">
              博境
            </span>
            <span class="hidden sm:inline-block h-4 w-px bg-ivory-300"></span>
            <div class="hidden sm:flex flex-col leading-none">
              <span class="text-[10px] font-semibold tracking-[0.22em] text-gilt-600 uppercase">
                PulseTicket
              </span>
              <span class="text-[10px] text-ink-400 mt-1 hidden lg:inline">
                数字文博 · 3D 虚拟展馆
              </span>
            </div>
          </div>
        </RouterLink>

        <!-- Minimalist Editorial Nav (Exact bottom hairline alignment) -->
        <nav class="h-full flex items-center gap-1 sm:gap-2 text-xs sm:text-sm font-medium shrink-0">
          <RouterLink
            to="/"
            class="relative h-full px-3 sm:px-4 text-ink-600 hover:text-ink-900 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            exact-active-class="!text-cinnabar-600 font-semibold after:content-[''] after:absolute after:left-3 after:right-3 after:bottom-0 after:h-[2px] after:bg-cinnabar-600"
          >
            <Compass class="w-4 h-4 shrink-0 opacity-80" />
            <span>展馆大厅</span>
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/orders"
            class="relative h-full px-3 sm:px-4 text-ink-600 hover:text-ink-900 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            active-class="!text-cinnabar-600 font-semibold after:content-[''] after:absolute after:left-3 after:right-3 after:bottom-0 after:h-[2px] after:bg-cinnabar-600"
          >
            <Ticket class="w-4 h-4 shrink-0 opacity-80" />
            <span>我的门票</span>
          </RouterLink>
          <RouterLink
            v-if="auth.isAdmin"
            to="/admin"
            class="ml-1.5 px-3 py-1.5 rounded-lg border border-ink-900/20 bg-ink-900 text-ivory-50 hover:bg-ink-800 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-xs"
          >
            <ShieldCheck class="w-3.5 h-3.5 text-gilt-300 shrink-0" />
            <span>运营台</span>
          </RouterLink>
        </nav>

        <!-- Account Controls -->
        <div class="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <template v-if="auth.isAuthenticated && auth.user">
            <div class="hidden md:flex items-center gap-2.5 whitespace-nowrap">
              <div class="w-7 h-7 rounded-full bg-ivory-200 border border-ivory-300 text-ink-800 font-serif text-xs font-bold flex items-center justify-center">
                {{ (auth.user.nickname || auth.user.username).slice(0, 1) }}
              </div>
              <div class="flex flex-col leading-tight">
                <span class="text-xs font-semibold text-ink-900">
                  {{ auth.user.nickname || auth.user.username }}
                </span>
                <span class="text-[10px] text-ink-400 tracking-wide">
                  {{ auth.user.role === 'ADMIN' ? '策展管理员' : '持票游客' }}
                </span>
              </div>
            </div>
            <button
              type="button"
              @click="handleLogout"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-ivory-300 bg-ivory-50 text-ink-600 hover:border-ink-400 hover:text-ink-900 transition whitespace-nowrap shrink-0"
            >
              <LogOut class="w-3.5 h-3.5 shrink-0" />
              <span class="hidden sm:inline">退出</span>
            </button>
          </template>
          <RouterLink
            v-else
            to="/login"
            class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-cinnabar-600 text-ivory-50 hover:bg-cinnabar-700 shadow-sm transition whitespace-nowrap shrink-0"
          >
            <LogIn class="w-3.5 h-3.5 shrink-0" />
            <span>登录 / 注册</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main class="flex-1">
      <RouterView />
    </main>

    <!-- Curatorial Colophon Footer -->
    <footer class="border-t border-ivory-300 bg-ivory-50/85 mt-14">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-500">
        <div class="flex items-center gap-2.5">
          <span class="w-5 h-5 rounded seal-mark text-[10px] shrink-0">境</span>
          <span class="font-serif tracking-wider text-ink-800 font-semibold">博境 · PulseTicket</span>
          <span class="text-ivory-400">|</span>
          <span>数字文博票务与 Web3D 虚拟展馆平台</span>
        </div>
        <div class="flex items-center gap-3.5 text-[11px] tracking-wide text-ink-400">
          <span>限量数字通票</span>
          <span>·</span>
          <span>账号直购不限时段</span>
          <span>·</span>
          <span>随时自助退票</span>
        </div>
      </div>
    </footer>
  </div>
</template>
