<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import QRCode from 'qrcode'

const props = defineProps<{
  value: string
  size?: number
  dimmed?: boolean
}>()

const dataUrl = ref('')

async function renderQr() {
  if (!props.value) return
  dataUrl.value = await QRCode.toDataURL(props.value, {
    width: props.size ?? 160,
    margin: 1,
    color: {
      dark: '#1A1714',
      light: '#FCFBF7'
    }
  })
}

onMounted(renderQr)
watch(() => props.value, renderQr)
</script>

<template>
  <div
    class="inline-flex items-center justify-center rounded-xl bg-ivory-50 p-2.5 border border-ivory-300 shadow-sm"
    :class="{ 'opacity-40 grayscale': dimmed }"
  >
    <img v-if="dataUrl" :src="dataUrl" :alt="value" :width="size ?? 160" :height="size ?? 160" class="rounded-md" />
  </div>
</template>
