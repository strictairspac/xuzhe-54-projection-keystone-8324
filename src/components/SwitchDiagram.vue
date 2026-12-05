<script setup lang="ts">
import { computed } from 'vue'
import type { SlotView } from '../domain/subtitle'
import type { Point } from '../domain/homography'

const props = defineProps<{ view: SlotView; wall: { width: number; height: number } }>()

const diagram = computed(() => {
  const { width, height } = props.wall
  const points = (polygon: Point[]) => polygon.map(point => point.map(value => value.toFixed(2)).join(',')).join(' ')
  const measured = props.view.status === 'measured'
  const tone = !measured ? 'neutral' : props.view.geometry.inside ? 'good' : 'warn'
  const wall = points([[0, 0], [width, 0], [width, height], [0, height]])
  return {
    width,
    height,
    tone,
    wall,
    frame: measured && props.view.geometry.ok ? points(props.view.geometry.frameWall) : '',
    subtitle: measured && props.view.geometry.ok ? points(props.view.geometry.wallQuad) : '',
    pending: !measured,
  }
})
</script>

<template>
  <svg class="switch-diagram" :viewBox="`0 0 ${diagram.width} ${diagram.height}`" role="img"
    :aria-label="view.label + '字幕落墙示意图'">
    <polygon class="wall" :points="diagram.wall" />
    <polygon v-if="diagram.frame" class="frame" :points="diagram.frame" />
    <polygon v-if="diagram.subtitle" class="subtitle" :data-tone="diagram.tone" :points="diagram.subtitle" />
    <text v-if="diagram.pending" class="diagram-note" :x="diagram.width / 2" :y="diagram.height / 2"
      text-anchor="middle" dominant-baseline="central">挪架中 · 待复测</text>
  </svg>
</template>
