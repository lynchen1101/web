<template>
  <svg
    class="mps-mini-bars"
    :viewBox="`0 0 ${width} ${height}`"
    role="img"
    :aria-label="ariaLabel || '分周形状'"
  >
    <template v-if="mode === 'pair'">
      <template v-for="(value, index) in values" :key="index">
        <rect
          :x="index * 14 + 1"
          :y="height - barHeight(value) - (otherValues ? otherBarHeight(index) : 0)"
          width="5"
          height="barHeight(value)"
          :fill="color"
        />
        <rect
          v-if="otherValues"
          :x="index * 14 + 7"
          :y="height - otherBarHeight(index)"
          width="5"
          height="otherBarHeight(index)"
          :fill="otherColor"
        />
      </template>
    </template>
    <template v-else>
      <rect
        v-for="(value, index) in values"
        :key="index"
        :x="index * ((width - 4) / values.length) + 2"
        :y="height - barHeight(value)"
        :width="(width - 4) / values.length - 3"
        :height="barHeight(value)"
        rx="1"
        :fill="color"
      />
    </template>
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    values: number[]
    otherValues?: number[]
    color?: string
    otherColor?: string
    mode?: 'single' | 'pair'
    width?: number
    height?: number
    ariaLabel?: string
  }>(),
  {
    otherValues: undefined,
    color: '#7ba7e8',
    otherColor: '#e6a23f',
    mode: 'single',
    width: 56,
    height: 22,
    ariaLabel: '',
  },
)

const max = computed(() => {
  const all = [...props.values, ...(props.otherValues ?? [])]
  return Math.max(1, ...all)
})

function barHeight(value: number) {
  return Math.max(1, (Math.max(0, value) / max.value) * (props.height - 2))
}

function otherBarHeight(index: number) {
  if (!props.otherValues) return 0
  return Math.max(1, (Math.max(0, props.otherValues[index] ?? 0) / max.value) * (props.height - 2))
}
</script>
