<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NPagination } from 'naive-ui'
import { columns, type Attrs, type Row, type Tab } from './process'
import { numberText } from './assets'

const props = defineProps<{ tab: Tab; records: Attrs[]; total?: Row }>()
const page = ref(1)
const size = ref(50)
const field = ref('')
const order = ref(1)
const fields = computed(() => columns[props.tab])
const shown = computed(() => {
  const all = props.records.slice()
  const key = field.value
  if (key) all.sort((a,b) => {
    const delta = Number(a[key]) - Number(b[key])
    return order.value * (Number.isFinite(delta) ? delta : String(a[key] ?? '').localeCompare(String(b[key] ?? ''), 'zh'))
  })
  return all.slice((page.value - 1) * size.value, page.value * size.value)
})
watch([() => props.records, size], () => { page.value = 1 })
function sort(key: string) {
  order.value = field.value === key ? -order.value : 1
  field.value = key
  page.value = 1
}
</script>

<template>
  <section class="report-box">
    <h3>{{ tab === 'wip' ? '工单执行矩阵' : '工单明细' }} <small>共 {{ records.length }} 行</small></h3>
    <div v-if="records.length" class="report-scroll">
      <table>
        <thead>
          <tr v-if="tab === 'wip'">
            <th v-for="[key,label] in fields.slice(0,4)" :key="key" rowspan="2">{{ label }}</th>
            <th colspan="5">开工执行</th><th colspan="6">完工执行</th>
          </tr>
          <tr>
            <th v-for="[key,label] in fields.slice(tab === 'wip' ? 4 : 0)" :key="key">
              <button @click="sort(key)">{{ label }}{{ field === key ? order > 0 ? ' ↑' : ' ↓' : '' }}</button>
            </th>
          </tr>
        </thead>
        <tbody><tr v-for="(record,index) in shown" :key="index">
          <td v-for="[key] in fields" :key="key" :class="{ late: tab === 'wip' && /^[sf]\d|^[sf]Unlisted/.test(key) && Number(record[key]) > 0 }">
            <template v-if="key === 'rate' && record[key] != null">
              <progress :value="Number(record[key])" max="100"></progress> {{ numberText(record[key]) }}%
            </template>
            <template v-else>{{ record[key] ?? '—' }}</template>
          </td>
        </tr></tbody>
      </table>
    </div>
    <p v-else class="muted">暂无明细数据</p>
    <p v-if="total" class="muted">合计工单数 {{ numberText(total.metric_num2) }} · 齐套数 {{ numberText(total.metric_text) }} · 齐套率 {{ numberText(total.metric_num) }}%</p>
    <n-pagination v-if="records.length > 50" v-model:page="page" v-model:page-size="size" :item-count="records.length" show-size-picker :page-sizes="[50,100,200]" />
  </section>
</template>

<style scoped>
th button { border:0; padding:0; background:none; color:inherit; }
th button:hover { color:var(--color-primary); }
thead tr:nth-child(2) th { top:32px; }
.late { color:#be3b3b; }
progress { width:64px; accent-color:#20a682; }
.n-pagination { margin-top:14px; justify-content:end; }
</style>
