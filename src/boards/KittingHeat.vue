<script setup lang="ts">
import { computed } from 'vue'
import type { Row } from './process'
const props = defineProps<{ rows: Row[] }>()
type Cell = { kits: number; orders: number }
function dayKey(day: string) {
  const [month,date] = day.split('-').map(Number)
  return (month < 6 ? month + 12 : month) * 100 + date
}
const tables = computed(() => {
  return [['factory','计划工厂'],['planner','计划员 AD'],['project','项目'],['group','加工计划小组']].map(([key,title]) => {
    const groups = new Map<string,Map<string,Cell>>()
    const days = new Set<string>()
    for (const row of props.rows) {
      if (row.grain !== 'heat' || row.series_key !== key || !row.attrs.day) continue
      const day = String(row.attrs.day)
      days.add(day)
      const cells = groups.get(row.metric_text) ?? new Map<string,Cell>()
      cells.set(day,{ kits:Number(row.attrs.kits ?? 0), orders:Number(row.attrs.orders ?? row.metric_num2 ?? 0) })
      groups.set(row.metric_text, cells)
    }
    const dates = [...days].sort((a,b) => dayKey(a) - dayKey(b))
    const records = [...groups].map(([name,cells]) => {
      const sum = { kits:0, orders:0 }
      for (const cell of cells.values()) { sum.kits += cell.kits; sum.orders += cell.orders }
      return { name, values:[sum,...dates.map(day => cells.get(day))].map(cell => {
        if (!cell?.orders) return null
        const rate = 100 * cell.kits / cell.orders
        return { ...cell, rate:rate.toFixed(1), color:rate >= 90 ? '#daf5ea' : rate >= 85 ? '#fff0ca' : '#ffe3e1' }
      }) }
    })
    return { title, dates, records }
  }).filter(item => item.records.length)
})
</script>

<template>
  <section v-for="table in tables" :key="table.title" class="report-box">
    <h3>{{ table.title }}齐套率</h3>
    <div class="report-scroll">
      <table>
        <thead><tr><th>{{ table.title }}</th><th>合计</th><th v-for="day in table.dates" :key="day">{{ day }}</th></tr></thead>
        <tbody><tr v-for="row in table.records" :key="row.name">
          <td>{{ row.name }}</td>
          <td v-for="(cell,i) in row.values" :key="i" :style="{background:cell?.color}">
            <template v-if="cell">{{ cell.rate }}%<br><small>{{ cell.kits }}/{{ cell.orders }}</small></template>
          </td>
        </tr></tbody>
      </table>
    </div>
  </section>
</template>
