<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { authApi } from '@/api/endpoints'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { Ticket, Sparkles, ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()

const mode = ref<'login' | 'register'>('login')
const submitting = ref(false)

const loginForm = reactive({
  username: 'demo',
  password: ''
})

const registerForm = reactive({
  username: '',
  password: '',
  nickname: '',
  phone: '',
  realName: '',
  idCard: ''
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
    } else if (res.user.role === 'ADMIN' || res.user.role === 'GATE_STAFF') {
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
  submitting.value = true
  try {
    const res = await authApi.register(registerForm)
    auth.setSession(res)
    toast.success('注册成功，已自动登录')
    router.push('/')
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
              <p class="text-xs text-slate-200 mt-0.5">实名分时预约 · 高并发防超卖文旅票务平台</p>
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
              <input
                v-model="loginForm.password"
                type="password"
                required
                placeholder="请输入密码"
                class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:ring-2 focus:ring-cinnabar-500/30 focus:border-cinnabar-500"
              />
            </div>

            <button
              type="submit"
              :disabled="submitting"
              class="w-full py-2.5 rounded-xl bg-cinnabar-600 text-white text-sm font-semibold hover:bg-cinnabar-700 disabled:opacity-60 transition shadow-sm"
            >
              {{ submitting ? '登录中...' : '立即登录' }}
            </button>

            <!-- Quick Demo Account Switcher -->
            <div class="pt-4 border-t border-ivory-200">
              <div class="flex items-center gap-1.5 text-xs text-slate-500 mb-2.5">
                <Sparkles class="w-3.5 h-3.5 text-amber-500" />
                一键填入内置演示账号（默认密码：Pulse@2026）
              </div>
              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  @click="fillDemo('demo')"
                  class="px-2.5 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-cinnabar-500 hover:bg-cinnabar-50 text-xs transition"
                >
                  <div class="font-semibold text-ink-900">游客 demo</div>
                  <div class="text-[10px] text-slate-500">USER</div>
                </button>
                <button
                  type="button"
                  @click="fillDemo('gate01')"
                  class="px-2.5 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-cinnabar-500 hover:bg-cinnabar-50 text-xs transition"
                >
                  <div class="font-semibold text-ink-900">检票 gate01</div>
                  <div class="text-[10px] text-slate-500">GATE_STAFF</div>
                </button>
                <button
                  type="button"
                  @click="fillDemo('admin')"
                  class="px-2.5 py-2 rounded-lg border border-ivory-300 bg-ivory-50 hover:border-cinnabar-500 hover:bg-cinnabar-50 text-xs transition"
                >
                  <div class="font-semibold text-ink-900">管理 admin</div>
                  <div class="text-[10px] text-slate-500">ADMIN</div>
                </button>
              </div>
            </div>
          </form>

          <!-- Register Form -->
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
              <input
                v-model="registerForm.password"
                type="password"
                required
                minlength="6"
                placeholder="至少 6 位"
                class="w-full px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 mb-1">手机号</label>
              <input
                v-model="registerForm.phone"
                placeholder="11 位大陆手机号（选填）"
                class="w-full px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
              />
            </div>
            <div class="pt-2 border-t border-ivory-200">
              <p class="text-[11px] text-slate-500 mb-2">可选：同步绑定默认实名出行人（证件号经加盐 SHA-256 脱敏存储）</p>
              <div class="grid grid-cols-2 gap-3">
                <input
                  v-model="registerForm.realName"
                  placeholder="真实姓名"
                  class="px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
                />
                <input
                  v-model="registerForm.idCard"
                  placeholder="18 位身份证号"
                  class="px-3 py-2 rounded-xl border border-ivory-300 bg-ivory-50 text-sm focus:outline-none focus:border-cinnabar-500"
                />
              </div>
            </div>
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
