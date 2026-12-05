<script setup lang="ts">
import { rowTime } from '../core/workspace'
import type { SlotView } from '../domain/subtitle'
import SwitchDiagram from './SwitchDiagram.vue'

defineProps<{ view: SlotView; wall: { width: number; height: number }; readonly: boolean }>()
const emit = defineEmits<{
  pick: [itemId: string]
  late: []
  begin: []
  submit: [corners: string]
  cancel: []
}>()

const phaseLabels: Record<string, string> = {
  opening: '开场实测',
  'late-pre-move': '挪架前·迟到存档',
  'post-move': '挪架后复测',
}
</script>

<template>
  <article class="panel slot-card">
    <div class="slot-head">
      <h2>{{ view.label }}</h2>
      <StatusPill :tone="view.status === 'measured' ? (view.geometry.inside ? 'good' : 'warn') : 'neutral'">
        {{ view.status === 'measured' ? (view.geometry.inside ? '字幕在墙内' : '字幕越墙') : '挪架中·待复测' }}
      </StatusPill>
    </div>
    <label class="field"><span>对应机位记录</span>
      <select :value="view.itemId" :disabled="readonly" @change="emit('pick', ($event.target as HTMLSelectElement).value)">
        <option value="" disabled>选择机位</option>
        <slot name="record-options" />
      </select>
    </label>

    <SwitchDiagram :view="view" :wall="wall" />

    <dl class="slot-facts">
      <div><dt>四角坐标</dt><dd><code>{{ view.corners || '—' }}</code>
        <small v-if="view.key === 'backup' && view.status === 'pending'">（挪架前数据，复测后更新）</small>
      </dd></div>
      <div><dt>原始画幅</dt><dd>{{ view.aspect }}</dd></div>
      <div><dt>字幕越墙</dt>
        <dd>{{ view.status === 'measured' && view.geometry.ok ? view.geometry.maxOutside.toFixed(1) + ' cm' : '待复测' }}</dd>
      </div>
    </dl>

    <div v-if="view.status === 'measured' && view.geometry.ok" class="slot-verdict" :data-tone="view.geometry.inside ? 'good' : 'warn'">
      {{ view.geometry.reason }}
    </div>

    <div v-if="view.key === 'backup'" class="slot-actions">
      <template v-if="view.status === 'pending'">
        <AppButton :disabled="readonly" @click="emit('late')">登记挪架前迟到测量</AppButton>
        <AppButton primary :disabled="readonly" @click="emit('begin')">开始挪架后复测</AppButton>
      </template>
    </div>

    <section v-if="view.history.length" class="slot-history">
      <h3>测量记录册</h3>
      <ol>
        <li v-for="(entry, index) in view.history" :key="index" :data-stale="entry.phase === 'late-pre-move'">
          <StatusPill :tone="entry.phase === 'post-move' ? 'good' : entry.phase === 'late-pre-move' ? 'warn' : 'neutral'">
            {{ phaseLabels[entry.phase] }}
          </StatusPill>
          <code>{{ entry.corners }}</code>
          <small>{{ rowTime(entry.at) }}</small>
        </li>
      </ol>
    </section>
  </article>
</template>
