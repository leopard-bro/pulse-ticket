<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Eye, EyeOff, Sparkles } from 'lucide-vue-next'
import { authApi, getErrorMessage } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { resolvePostLoginRoute } from '@/utils/navigation'
import { validatePhone } from '@/utils/validation'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()

const mode = ref<'login' | 'register'>('login')
const submitting = ref(false)
const showLoginPassword = ref(false)
const showRegisterPassword = ref(false)

const loginForm = reactive({
  username: 'demo',
  password: ''
})

const registerForm = reactive({
  username: '',
  password: '',
  nickname: '',
  phone: ''
})

function fillDemo(username: string) {
  mode.value = 'login'
  loginForm.username = username
  loginForm.password = 'Pulse@2026'
}

async function handleLogin() {
  submitting.value = true
  try {
    const res = await authApi.login(loginForm)
    auth.setSession(res)
    toast.success(`欢迎归来，${res.user.nickname || res.user.username}`)
    const target = resolvePostLoginRoute(route.query.redirect, res.user.role)
    router.replace(target)
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '登录失败'))
  } finally {
    submitting.value = false
  }
}

async function handleRegister() {
  const phoneErr = validatePhone(registerForm.phone, false)
  if (phoneErr) {
    toast.error(phoneErr)
    return
  }
  submitting.value = true
  try {
    const res = await authApi.register(registerForm)
    auth.setSession(res)
    toast.success('注册成功，已为您自动登录')
    const target = resolvePostLoginRoute(route.query.redirect, res.user.role)
    router.replace(target)
  } catch (e: unknown) {
    toast.error(getErrorMessage(e, '注册失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-ivory-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
    <div class="max-w-4xl w-full mx-auto">
      <RouterLink
        to="/"
        class="inline-flex items-center gap-1.5 text-xs sm:text-sm text-ink-500 hover:text-cinnabar-600 transition mb-6"
      >
        <ArrowLeft class="w-4 h-4" />
        返回展馆大厅
      </RouterLink>

      <div class="xuan-card rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-curatorial-lg">
        <!-- Left Curatorial Exhibition Visual Panel -->
        <div class="lg:col-span-5 relative bg-ink-950 text-ivory-50 overflow-hidden min-h-[220px] lg:min-h-[540px] flex flex-col justify-between p-7 sm:p-8">
          <img
            src="/covers/palace-3d.jpg"
            alt="故宫博物院 3D 中轴线"
            class="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/60 to-ink-950/35"></div>

          <!-- Top Brand Seal: 博境 -->
          <div class="relative z-10 flex items-center gap-3">
            <div class="w-9 h-9 rounded-md seal-mark text-lg shadow">境</div>
            <div>
              <div class="font-serif text-lg font-bold tracking-[0.14em] text-ivory-50">博境</div>
              <div class="text-[10px] tracking-[0.22em] text-gilt-300 uppercase">PulseTicket</div>
            </div>
          </div>

          <!-- Bottom Poetic Statement -->
          <div class="relative z-10 space-y-3 pt-10">
            <div class="h-px w-8 bg-gilt-300/70"></div>
            <h1 class="font-serif text-2xl font-bold leading-snug tracking-wide text-ivory-50">
              一票启幕，<br />云游千年文博
            </h1>
            <p class="text-xs text-ivory-200/80 leading-relaxed">
              登录即可申领限量数字通票，收藏纪念票根并随时步入故宫中轴线与三星堆 3D 实景展厅。
            </p>
          </div>
        </div>

        <!-- Right Authentication Form -->
        <div class="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-ivory-50">
          <!-- Mode Switch -->
          <div class="grid grid-cols-2 p-1 rounded-xl bg-ivory-200/80 border border-ivory-300/60 mb-7 text-xs sm:text-sm font-medium">
            <button
              type="button"
              @click="mode = 'login'"
              class="py-2 rounded-lg transition"
              :class="
                mode === 'login'
                  ? 'bg-ivory-50 text-ink-900 shadow-sm font-semibold'
                  : 'text-ink-500 hover:text-ink-900'
              "
            >
              账号登录
            </button>
            <button
              type="button"
              @click="mode = 'register'"
              class="py-2 rounded-lg transition"
              :class="
                mode === 'register'
                  ? 'bg-ivory-50 text-ink-900 shadow-sm font-semibold'
                  : 'text-ink-500 hover:text-ink-900'
              "
            >
              新游客注册
            </button>
          </div>

          <!-- Login Form -->
          <form v-if="mode === 'login'" @submit.prevent="handleLogin" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-ink-600 mb-1.5">用户名</label>
              <input
                v-model="loginForm.username"
                required
                placeholder="请输入用户名"
                class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/60 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-cinnabar-600/15 focus:border-cinnabar-600/70 focus:bg-ivory-50 transition"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-ink-600 mb-1.5">密码</label>
              <div class="relative">
                <input
                  v-model="loginForm.password"
                  :type="showLoginPassword ? 'text' : 'password'"
                  required
                  placeholder="请输入密码"
                  class="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/60 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-cinnabar-600/15 focus:border-cinnabar-600/70 focus:bg-ivory-50 transition"
                />
                <button
                  type="button"
                  @click="showLoginPassword = !showLoginPassword"
                  :aria-label="showLoginPassword ? '隐藏密码' : '显示密码'"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-400 hover:text-ink-800 transition"
                >
                  <EyeOff v-if="showLoginPassword" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              :disabled="submitting"
              class="w-full py-3 rounded-xl bg-cinnabar-600 text-ivory-50 text-sm font-semibold hover:bg-cinnabar-700 disabled:opacity-60 transition shadow-sm tracking-wide"
            >
              {{ submitting ? '登录中...' : '步入博境' }}
            </button>

            <!-- Quick Demo Account Switcher -->
            <div class="pt-5 mt-2 border-t border-ivory-200">
              <div class="flex items-center gap-1.5 text-xs text-ink-600 mb-3">
                <Sparkles class="w-3.5 h-3.5 text-gilt-600" />
                一键填入体验账号（默认密码：<span class="font-mono text-ink-800">Pulse@2026</span>）
              </div>
              <div class="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  @click="fillDemo('demo')"
                  class="px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/70 hover:border-cinnabar-600/60 hover:bg-cinnabar-50/60 text-left text-xs transition"
                >
                  <div class="font-semibold text-ink-900">游客 demo</div>
                  <div class="text-[11px] text-ink-600 mt-0.5">申领通票与 3D 漫游</div>
                </button>
                <button
                  type="button"
                  @click="fillDemo('admin')"
                  class="px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/70 hover:border-cinnabar-600/60 hover:bg-cinnabar-50/60 text-left text-xs transition"
                >
                  <div class="font-semibold text-ink-900">管理员 admin</div>
                  <div class="text-[11px] text-ink-600 mt-0.5">放票配置与一致性监控</div>
                </button>
              </div>
            </div>
          </form>

          <!-- Register Form -->
          <form v-else @submit.prevent="handleRegister" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label class="block text-xs font-medium text-ink-600 mb-1.5">用户名 *</label>
                <input
                  v-model="registerForm.username"
                  required
                  placeholder="字母 / 数字 / 下划线"
                  class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/60 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-600/70 focus:bg-ivory-50 transition"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-ink-600 mb-1.5">昵称</label>
                <input
                  v-model="registerForm.nickname"
                  placeholder="如：林清欢"
                  class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/60 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-600/70 focus:bg-ivory-50 transition"
                />
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-ink-600 mb-1.5">登录密码 *</label>
              <div class="relative">
                <input
                  v-model="registerForm.password"
                  :type="showRegisterPassword ? 'text' : 'password'"
                  required
                  minlength="6"
                  placeholder="至少 6 位字符"
                  class="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/60 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-600/70 focus:bg-ivory-50 transition"
                />
                <button
                  type="button"
                  @click="showRegisterPassword = !showRegisterPassword"
                  :aria-label="showRegisterPassword ? '隐藏密码' : '显示密码'"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-400 hover:text-ink-800 transition"
                >
                  <EyeOff v-if="showRegisterPassword" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-ink-600 mb-1.5">手机号（选填）</label>
              <input
                v-model="registerForm.phone"
                placeholder="11 位大陆手机号"
                class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-100/60 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-600/70 focus:bg-ivory-50 transition"
              />
            </div>
            <p class="text-[11px] text-ink-500">
              注册后即可使用当前账号直接申领 3D 虚拟参观数字通票，无需填报他人身份信息。
            </p>
            <button
              type="submit"
              :disabled="submitting"
              class="w-full py-3 rounded-xl bg-cinnabar-600 text-ivory-50 text-sm font-semibold hover:bg-cinnabar-700 disabled:opacity-60 transition shadow-sm tracking-wide"
            >
              {{ submitting ? '注册中...' : '注册并进入博境' }}
            </button>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>
