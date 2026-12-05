<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWorkspace, workspace } from '../store'
import { evaluateSwitch } from '../domain/subtitle'
import type { SubtitleBox } from '../core/types'
import SectionHead from './SectionHead.vue'
import SlotCard from './SlotCard.vue'
import RemeasureDialog from './RemeasureDialog.vue'

const app = useWorkspace()
const board = computed(() => app.state.switchboard)
const decision = computed(() => evaluateSwitch(board.value, app.state.items))
const readonly = computed(() => app.state.role === 'reader')

const boxDraft = ref<SubtitleBox>({ ...board.value.box })
const wallDraft = ref({ ...board.value.wall })
const feedback = ref('')
const remeasureOpen = ref(false)

// 外部重置（或存储回填）后同步本地草稿
watch(board, value => {
  boxDraft.value = { ...value.box }
  wallDraft.value = { ...value.wall }
}, { deep: true })

function report(message: string) {
  feedback.value = message
}
function saveBox() {
  report(workspace.updateSubtitleBox({ ...boxDraft.value }))
}
function saveWall() {
  report(workspace.updateWall(Number(wallDraft.value.width), Number(wallDraft.value.height)))
}
function pickSlot(key: 'main' | 'backup', itemId: string) {
  report(workspace.switchRecord(key, itemId))
}
function registerLate() {
  report(workspace.registerLateMeasurement())
}
function beginRemeasure() {
  report(workspace.beginRemeasure())
  remeasureOpen.value = true
}
function submitRemeasure(corners: string) {
  const error = workspace.submitRemeasure(corners)
  if (error) {
    report(error)
    return
  }
  feedback.value = ''
  remeasureOpen.value = false
}
function cancelRemeasure() {
  report(workspace.cancelRemeasure())
  remeasureOpen.value = false
}
function resetStory() {
  remeasureOpen.value = false
  report(workspace.resetSwitchboard())
}

const boxFields: { key: keyof SubtitleBox; label: string }[] = [
  { key: 'x', label: '左缘 x' },
  { key: 'y', label: '上缘 y' },
  { key: 'width', label: '宽度' },
  { key: 'height', label: '高度' },
]
</script>

<template>
  <section class="switchboard">
    <SectionHead title="放映交接 · 字幕机位核对" hint="在原片上框出整条字幕，按主位与备用位的实测四角核对字幕是否越墙，决定能否换位。" />

    <section class="panel decision-panel" :data-tone="decision.canSwitch ? 'good' : 'neutral'">
      <div class="decision-row">
        <div>
          <h2>开场决定</h2>
          <StatusPill :tone="decision.canOpen ? 'good' : 'warn'">
            {{ decision.canOpen ? '可照常开场' : '暂缓开场' }}
          </StatusPill>
          <p class="decision-text">{{ decision.openReason }}</p>
        </div>
        <div>
          <h2>换位决定</h2>
          <StatusPill :tone="decision.canSwitch ? 'good' : 'neutral'">
            {{ decision.canSwitch ? '可换到备用位' : '不可换位' }}
          </StatusPill>
          <p class="decision-text">{{ decision.switchReason }}</p>
        </div>
      </div>
    </section>

    <div class="switch-grid">
      <section class="panel">
        <h2>原片字幕框 <small>归一化画幅比例（0–1）</small></h2>
        <div class="form-grid compact">
          <label v-for="field in boxFields" :key="field.key" class="field">
            <span>{{ field.label }}</span>
            <input v-model.number="boxDraft[field.key]" type="number" min="0" max="1" step="0.01" :disabled="readonly" />
          </label>
        </div>
        <div class="actions action-row">
          <AppButton primary :disabled="readonly" @click="saveBox">框定整条字幕</AppButton>
        </div>

        <h2 class="wall-heading">白墙坐标边 <small>cm</small></h2>
        <div class="form-grid compact">
          <label class="field"><span>墙宽</span>
            <input v-model.number="wallDraft.width" type="number" min="1" :disabled="readonly" /></label>
          <label class="field"><span>墙高</span>
            <input v-model.number="wallDraft.height" type="number" min="1" :disabled="readonly" /></label>
        </div>
        <div class="actions action-row">
          <AppButton :disabled="readonly" @click="saveWall">更新墙面</AppButton>
          <AppButton :disabled="readonly" @click="resetStory">重置开场状态</AppButton>
        </div>
        <p v-if="feedback" class="feedback" role="alert">{{ feedback }}</p>
        <p v-if="readonly" class="muted">访客身份仅可查看交接状态。</p>
      </section>

      <SlotCard :view="decision.main" :wall="board.wall" :readonly="readonly" @pick="pickSlot('main', $event)">
        <template #record-options>
          <option v-for="item in app.state.items" :key="item.id" :value="item.id">{{ item.name }} · {{ item.id }}</option>
        </template>
      </SlotCard>

      <SlotCard :view="decision.backup" :wall="board.wall" :readonly="readonly"
        @pick="pickSlot('backup', $event)" @late="registerLate" @begin="beginRemeasure" @submit="submitRemeasure" @cancel="cancelRemeasure">
        <template #record-options>
          <option v-for="item in app.state.items" :key="item.id" :value="item.id">{{ item.name }} · {{ item.id }}</option>
        </template>
      </SlotCard>
    </div>

    <RemeasureDialog v-if="remeasureOpen" :slot="board.slots.backup" :readonly="readonly"
      @submit="submitRemeasure" @cancel="cancelRemeasure" />
  </section>
</template>
