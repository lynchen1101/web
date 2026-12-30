<template>
  <header class="mps-header">
    <div class="report-heading">
      <div><h1>MPS 主计划分析报告</h1><p>查看主计划波动、排产均衡性与计划执行情况。</p></div>
      <small>{{ statusText || `数据更新于 ${updatedAt}` }}</small>
    </div>

    <div class="mps-toolbar">
      <div class="mps-entity-toggle" role="group" aria-label="数据范围">
        <button
          v-for="option in ENTITY_OPTIONS"
          :key="option.value"
          type="button"
          :class="{ active: entity === option.value }"
          @click="$emit('update:entity', option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <label class="mps-period-field">
        <span>期次</span>
        <span class="mps-select mps-period-select">
          <select :value="period" aria-label="期次" @change="onPeriodChange">
            <option v-for="option in periodList" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </span>
      </label>

      <Teleport defer to="#workspace-actions">
        <span class="spacer"></span>
        <div class="bar-actions">
        <button type="button" class="mps-btn-outline" @click="$emit('refresh')">刷新数据</button>
        <button type="button" class="mps-btn-outline" @click="$emit('upload')">上传数据</button>

        <span class="mps-updated" :class="{ 'is-status': !!statusText }">
          {{ statusText || `数据更新于 ${updatedAt}` }}
        </span>
        </div>
      </Teleport>
    </div>
  </header>

  <div class="mps-tabs-wrap">
    <nav class="mps-tabs" role="tablist" aria-label="分析维度">
      <button
        v-for="tab in TABS"
        :key="tab"
        type="button"
        role="tab"
        class="mps-tab"
        :class="{ active: activeTab === tab }"
        :aria-selected="activeTab === tab"
        @click="$emit('update:activeTab', tab)"
      >
        {{ tab }}
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ENTITY_OPTIONS } from '../constants'
import type { MpsEntity } from '../types'

const TABS = ['波动率分析', '均衡性分析', '计划有效性']

const props = withDefaults(
  defineProps<{
    entity: MpsEntity
    period: string
    updatedAt: string
    activeTab: string
    periodOptions?: string[]
    statusText?: string
  }>(),
  {
    periodOptions: () => [],
    statusText: '',
  },
)

const emit = defineEmits<{
  (event: 'update:entity', value: MpsEntity): void
  (event: 'update:period', value: string): void
  (event: 'update:activeTab', value: string): void
  (event: 'refresh'): void
  (event: 'upload'): void
}>()

const periodList = computed(() => props.periodOptions)

function onPeriodChange(event: Event) {
  emit('update:period', (event.target as HTMLSelectElement).value)
}
</script>
