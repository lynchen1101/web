<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Row } from './process'
const props = defineProps<{ rows: Row[] }>()
const view = ref('计划好')
const groups = computed(() => {
  const result = new Map<string,Row[]>()
  for (const row of props.rows) {
    if (row.grain !== 'meter' || row.series_key !== view.value) continue
    const key = row.metric_text || '指标'
    if (!result.has(key)) result.set(key, [])
    result.get(key)!.push(row)
  }
  return [...result]
})
const cards = computed(() => props.rows.filter(row => row.grain === 'card' && row.series_key === '执行好'))
</script>

<template>
  <div class="report-tabs">
    <button v-for="name in ['计划好','执行好']" :key="name" :class="{active:view===name}" @click="view=name">{{ name }}</button>
  </div>
  <section v-for="[label,items] in groups" :key="label" class="report-box">
    <h3>{{ label }}</h3>
    <div v-for="row in items" :key="row.bucket_key" class="meter">
      <span>{{ row.bucket_key }}</span>
      <progress :class="{bad:row.attrs.ok === false, warn:row.attrs.ok == null}" :value="row.attrs.pending ? 0 : Number(row.metric_num)" :max="Math.max(1,Number(row.metric_num2),Number(row.metric_num))"></progress>
      <b v-if="row.attrs.pending">待定</b>
      <b v-else>{{ row.metric_num ?? '—' }}{{ /比例|率|Unrelease/.test(row.bucket_key) ? '%' : '' }}{{ row.metric_num2 != null ? ` → ${row.metric_num2}` : '' }}</b>
    </div>
  </section>
  <section v-if="view==='执行好' && cards.length" class="report-box">
    <h3>业务结果</h3>
    <p v-for="item in cards" :key="item.bucket_key">{{ item.bucket_key }} · {{ item.metric_text || '待接入' }}</p>
  </section>
  <div v-else-if="!groups.length" class="report-box muted">当前条件下暂无变革进展数据。</div>
</template>

<style scoped>
.meter { display:flex; align-items:center; gap:16px; margin:12px 0; flex-wrap:wrap; }
.meter span { min-width:160px; }
progress { flex:1; accent-color:#20a682; }
.bad { accent-color:#e26f74; }
.warn { accent-color:#eaae4e; }
</style>
