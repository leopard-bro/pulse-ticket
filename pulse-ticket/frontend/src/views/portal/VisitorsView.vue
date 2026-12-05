<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { visitorApi } from '@/api/endpoints'
import { useToastStore } from '@/stores/toast'
import type { VisitorVO } from '@/types/api'
import { Users, Plus, Star, Trash2 } from 'lucide-vue-next'

const toast = useToastStore()
const visitors = ref<VisitorVO[]>([])
const loading = ref(true)
const submitting = ref(false)

const form = reactive({
  realName: '',
  idCard: '',
  phone: '',
  isDefault: false
})

async function loadVisitors() {
  loading.value = true
  try {
    visitors.value = await visitorApi.list()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '加载出行人失败')
  } finally {
    loading.value = false
  }
}

async function handleCreate() {
  submitting.value = true
  try {
    await visitorApi.create(form)
    toast.success('实名出行人添加成功')
    form.realName = ''
    form.idCard = ''
    form.phone = ''
    form.isDefault = false
    await loadVisitors()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '添加失败')
  } finally {
    submitting.value = false
  }
}

async function handleSetDefault(id: number) {
  try {
    await visitorApi.setDefault(id)
    toast.success('已设为默认出行人')
    await loadVisitors()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '设置失败')
  }
}

async function handleDelete(id: number) {
  if (!window.confirm('确认删除该常用出行人吗？')) return
  try {
    await visitorApi.remove(id)
    toast.success('已删除')
    await loadVisitors()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '删除失败')
  }
}

onMounted(loadVisitors)
</script>

<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
    <!-- Left List -->
    <div class="lg:col-span-7 space-y-4">
      <div>
        <h1 class="font-serif text-2xl font-bold text-ink-900 flex items-center gap-2">
          <Users class="w-6 h-6 text-cinnabar-600" />
          常用实名出行人
        </h1>
        <p class="text-xs text-slate-500 mt-1">证件号经加盐 SHA-256 脱敏摘要存储，支持一人一票强校验且绝不明文落库</p>
      </div>

      <div v-if="loading" class="bg-white rounded-2xl h-48 border border-ivory-300 animate-pulse"></div>

      <div v-else-if="visitors.length === 0" class="bg-white rounded-2xl border border-ivory-300 p-8 text-center text-sm text-slate-500">
        还没有添加实名出行人，请在右侧添加。
      </div>

      <div v-else class="space-y-3">
        <div
          v-for="v in visitors"
          :key="v.id"
          class="bg-white rounded-2xl border border-ivory-300 p-4 shadow-sm flex items-center justify-between gap-4"
        >
          <div>
            <div class="flex items-center gap-2">
              <span class="font-semibold text-base text-ink-900">{{ v.realName }}</span>
              <span
                v-if="v.default"
                class="text-[11px] px-2 py-0.5 rounded-full bg-cinnabar-50 text-cinnabar-700 font-medium"
              >
                默认出行人
              </span>
            </div>
            <div class="text-xs text-slate-500 mt-1 tabular-nums">
              身份证：{{ v.idCardMasked }}
              <span v-if="v.phoneMasked" class="ml-3">手机：{{ v.phoneMasked }}</span>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="!v.default"
              @click="handleSetDefault(v.id)"
              class="px-2.5 py-1.5 rounded-lg border border-ivory-300 text-xs text-slate-600 hover:border-amber-400 hover:text-amber-700 inline-flex items-center gap-1"
            >
              <Star class="w-3.5 h-3.5" />
              设为默认
            </button>
            <button
              @click="handleDelete(v.id)"
              class="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
              title="删除"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Right Form -->
    <div class="lg:col-span-5">
      <div class="bg-white rounded-2xl border border-ivory-300 p-6 shadow-sm sticky top-24">
        <h2 class="font-serif text-lg font-bold text-ink-900 mb-4 flex items-center gap-1.5">
          <Plus class="w-4 h-4 text-cinnabar-600" />
          新增出行人
        </h2>
        <form @submit.prevent="handleCreate" class="space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">真实姓名 *</label>
            <input
              v-model="form.realName"
              required
              placeholder="与身份证一致"
              class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">18 位身份证号 *</label>
            <input
              v-model="form.idCard"
              required
              placeholder="例如 320102199610084512"
              class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">联系手机号</label>
            <input
              v-model="form.phone"
              placeholder="11 位手机号（选填）"
              class="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 bg-ivory-50 text-sm"
            />
          </div>
          <label class="flex items-center gap-2 text-xs text-slate-600">
            <input v-model="form.isDefault" type="checkbox" class="accent-cinnabar-600" />
            设为默认抢票出行人
          </label>
          <button
            type="submit"
            :disabled="submitting"
            class="w-full py-2.5 rounded-xl bg-cinnabar-600 hover:bg-cinnabar-700 text-white text-sm font-semibold shadow-sm transition"
          >
            {{ submitting ? '保存中...' : '保存出行人' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>
