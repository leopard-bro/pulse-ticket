<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { authApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { Ticket, Sparkles, ArrowLeft, Eye, EyeOff } from 'lucide-vue-next'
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
    toast.success(`欢迎回来，${res.user.nickname || res.user.username}`)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    if (redirect) {
      router.push(redirect)
    } else if (res.user.role === 'ADMIN') {
      router.push('/admin')
    } else {
      router.push('/')
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '登录失败')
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
    toast.success('注册成功，已自动登录')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    router.push(redirect || '/')
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '注册失败')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-ivory-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
    <div class="max-w-md w-full mx-auto">
      <RouterLink to="/" class="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-cinnabar-600 mb-6">
        <ArrowLeft class="w-4 h-4" />
        返回景区大厅
      </RouterLink>

      <div class="bg-white rounded-2xl shadow-lg border border-ivory-300 overflow-hidden">
        <!-- Brand Header -->
        <div class="bg-gradient-to-br from-ink-900 via-ink-800 to-cinnabar-700 px-6 py-7 text-white">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
              <Ticket class="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <h1 class="font-serif text-xl font-bold tracking-wide">脉票 · PulseTicket</h1>
              <p class="text-xs text-slate-200 mt-0.5">高并发 3D 虚拟文旅票务平台</p>
            </div>
          </div>
        </div>

        <div class="p-6">
          <!-- Mode Switch -->
          <div class="grid grid-cols-2 p-1 rounded-xl bg-ivory-200 mb-6 text-sm font-medium">
            <button
              type="button"
              @click="mode = 'login'"
              class="py-2 rounded-lg transition"
              :class="mode === 'login' ? 'bg-white text-ink-900 shadow-sm' : 'text-slate-600 hover:text-ink-900'"
            >
              账号登录
            </button>
            <button
              type="button"
              @click="mode = 'register'"
              class="py-2 rounded-lg transition"
              :class="mode === 'register' ? 'bg-white text-ink-900 shadow-sm' : 'text-slate-600 hover:text-ink-900'"
            >
              新游客注册
            </button>
          </div>

          <!-- Login Form -->
          <form v-if="mode === 'login'" @submit.prevent="handleLogin" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-slate-600 mb-1.5">用户名</label>
              <input
                v-model="loginForm.username"
                required
                placeholder="请输入用户名"
                class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:ring-2 focus:ring-cinnabar-500/30 focus:border-cinnabar-500"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 mb-1.5">密码</label>
              <div class="relative">
                <input
                  v-model="loginForm.password"
                  :type="showLoginPassword ? 'text' : 'password'"
                  required
                  placeholder="请输入密码"
                  class="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:ring-2 focus:ring-cinnabar-500/30 focus:border-cinnabar-500"
                />
                <button
                  type="button"
                  @click="showLoginPassword = !showLoginPassword"
                  :aria-label="showLoginPassword ? '隐藏密码' : '显示密码'"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-ink-800 transition"
                >
                  <EyeOff v-if="showLoginPassword" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              :disabled="submitting"
              class="w-full py-2.5 rounded-xl bg-cinnabar-600 text-white text-sm font-semibold hover:bg-cinnabar-700 disabled:opacity-60 transition shadow-sm"
            >
              {{ submitting ? '登录中...' : '立即登录' }}
            </button>

            <!-- Quick Demo Account Switcher (2 roles: USER & ADMIN) -->
            <div class="pt-4 border-t border-ivory-200">
              <div class="flex items-center gap-1.5 text-xs text-slate-500 mb-2.5">
                <Sparkles class="w-3.5 h-3.5 text-amber-500" />
                一键填入内置演示账号（默认密码：Pulse@2026）
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  @click="fillDemo('demo')"
                  class="px-3 py-2.5 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-cinnabar-500 hover:bg-cinnabar-50 text-xs transition"
                >
                  <div class="font-semibold text-ink-900">游客 demo</div>
                  <div class="text-[10px] text-slate-500 mt-0.5">购票与 3D 参观体验</div>
                </button>
                <button
                  type="button"
                  @click="fillDemo('admin')"
                  class="px-3 py-2.5 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-cinnabar-500 hover:bg-cinnabar-50 text-xs transition"
                >
                  <div class="font-semibold text-ink-900">管理员 admin</div>
                  <div class="text-[10px] text-slate-500 mt-0.5">放票、对账与系统监控</div>
                </button>
              </div>
            </div>
          </form>

          <!-- Register Form (Account-only, no third-party ID card needed) -->
          <form v-else @submit.prevent="handleRegister" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-slate-600 mb-1">用户名 *</label>
                <input
                  v-model="registerForm.username"
                  required
                  placeholder="字母/数字/下划线"
                  class="w-full px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600 mb-1">昵称</label>
                <input
                  v-model="registerForm.nickname"
                  placeholder="如：林清欢"
                  class="w-full px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
                />
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 mb-1">登录密码 *</label>
              <div class="relative">
                <input
                  v-model="registerForm.password"
                  :type="showRegisterPassword ? 'text' : 'password'"
                  required
                  minlength="6"
                  placeholder="至少 6 位"
                  class="w-full pl-3 pr-10 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
                />
                <button
                  type="button"
                  @click="showRegisterPassword = !showRegisterPassword"
                  :aria-label="showRegisterPassword ? '隐藏密码' : '显示密码'"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-ink-800 transition"
                >
                  <EyeOff v-if="showRegisterPassword" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 mb-1">手机号（选填）</label>
              <input
                v-model="registerForm.phone"
                placeholder="11 位大陆手机号"
                class="w-full px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
              />
            </div>
            <p class="text-[11px] text-slate-500">
              注册后即可使用当前账号直接购买/领取 3D 虚拟参观门票，无需填写他人身份信息。
            </p>
            <button
              type="submit"
              :disabled="submitting"
              class="w-full py-2.5 rounded-xl bg-cinnabar-600 text-white text-sm font-semibold hover:bg-cinnabar-700 disabled:opacity-60 transition"
            >
              {{ submitting ? '注册中...' : '注册并进入脉票' }}
            </button>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>
