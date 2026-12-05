<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { FrameSlot } from '../core/types'

const props = defineProps<{ slot: FrameSlot; readonly: boolean }>()
const emit = defineEmits<{ submit: [corners: string]; cancel: [] }>()

const draft = ref(props.slot.corners)
const error = ref('')
const dialog = ref<HTMLElement>()
let previous: HTMLElement | null

watch(() => props.slot.corners, value => { draft.value = value })
onMounted(() => {
  previous = document.activeElement as HTMLElement | null
  dialog.value?.querySelector('textarea')?.focus()
})
onBeforeUnmount(() => { previous?.focus() })

function confirm() {
  if (!draft.value.trim()) {
    error.value = '请填写复测四角。'
    return
  }
  emit('submit', draft.value)
}
</script>

<template>
  <div class="edit-layer" @keydown.esc="emit('cancel')">
    <section ref="dialog" class="edit-sheet remeasure-sheet" role="dialog" aria-modal="true" aria-labelledby="remeasure-heading">
      <div class="editor-title">
        <h2 id="remeasure-heading">备用位挪架后复测</h2>
        <AppButton @click="emit('cancel')">中断复测</AppButton>
      </div>
      <p class="muted">按左上、右上、右下、左下填写墙坐标（x,y；以分号分隔）。关闭或中断不会保存草稿，重开恢复为挪架后的待测状态。</p>
      <form class="form-grid" novalidate @submit.prevent="confirm">
        <label class="field"><span>实测四角</span>
          <textarea v-model="draft" rows="4" placeholder="18,19;201,18;200,121;18,119" />
        </label>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <div class="actions action-row">
          <AppButton primary type="submit" :disabled="readonly">提交复测</AppButton>
          <AppButton @click="emit('cancel')">中断，恢复待测</AppButton>
        </div>
      </form>
    </section>
  </div>
</template>
