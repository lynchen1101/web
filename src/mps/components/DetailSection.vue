<template>
  <section id="vol-detail" class="mps-section mps-anchor-section">
    <SectionTitle title="四、波动明细">
      <template #actions>
        <button type="button" class="mps-btn-ghost" @click="exportDetailCsv">导出 Excel 明细</button>
        <button type="button" class="mps-btn-light" @click="$emit('generate-report')">生成图形报告</button>
      </template>
    </SectionTitle>

    <div class="mps-table-card mps-detail-card">
      <MpsFilterBar aria-label="波动明细筛选">
        <MpsFilterSelect v-model="productLine" label="产品线" :options="lineFilterOptions" />
        <MpsFilterSelect v-model="project" label="项目号" :options="projectFilterOptions" />
        <MpsFilterSelect v-model="filterCode" label="编码" :options="codeFilterOptions" />
        <MpsFilterSelect v-model="description" label="描述" :options="descriptionFilterOptions" />
        <MpsFilterSelect v-model="planner" label="主计划员" :options="plannerFilterOptions" />
        <MpsFilterSelect v-model="volFilter" label="波动率" :options="volatilityFilterOptions" />
        <MpsFilterSelect v-model="reasonFilter" label="原因" :options="reasonFilterOptions" />
        <MpsFilterSelect v-model="sortBy" label="排序" :options="sortOptions" />
        <template #actions>
          <button type="button" class="mps-btn-primary" @click="applyFilters">搜索</button>
          <button type="button" class="mps-btn-reset" @click="resetFilters">重置</button>
        </template>
      </MpsFilterBar>


      <div class="mps-table-scroll mps-detail-table-wrap">
        <table class="mps-table mps-detail-table">
          <colgroup>
            <col style="width: 36px" />
            <col style="width: 186px" />
            <col style="width: 62px" />
            <col style="width: 70px" />
            <col style="width: 58px" />
            <col style="width: 42px" />
            <col style="width: 66px" />
            <col style="width: 66px" />
            <col style="width: 66px" />
            <col style="width: 66px" />
            <col style="width: 74px" />
            <col style="width: 56px" />
            <col style="width: 68px" />
            <col style="width: 78px" />
            <col style="width: 182px" />
            <col style="width: 100px" />
          </colgroup>
          <thead>
            <tr>
              <th>#</th>
              <th class="align-left">编码 / 物料描述</th>
              <th>产品线</th>
              <th>项目号</th>
              <th>主计划员</th>
              <th>数据</th>
              <th v-for="week in weekHeaders" :key="week.name">
                <span class="mps-th-week">{{ week.name }}</span>
                <span class="mps-th-sub">{{ week.date }}</span>
              </th>
              <th><span class="mps-th-stack">W1~W4 合计</span></th>
              <th>波动率</th>
              <th><span class="mps-th-stack">对整体<br />影响</span></th>
              <th><span class="mps-th-stack">计算量<br />波动比例</span></th>
              <th class="align-left">原因分析</th>
              <th class="align-left">备注</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(row, index) in pagedRows" :key="row.id">
              <tr class="mps-current-row">
                <td rowspan="2" class="mps-row-num">{{ (page - 1) * pageSize + index + 1 }}</td>
                <td rowspan="2" class="align-left mps-detail-code-cell">
                  <div class="mps-code">{{ row.code }}</div>
                  <div v-if="row.name" class="mps-code-name">{{ row.name }}</div>
                  <div v-if="row.version" class="mps-code-version">{{ row.version }}</div>
                </td>
                <td rowspan="2">{{ row.productLine }}</td>
                <td rowspan="2">{{ row.projectCode }}</td>
                <td rowspan="2">{{ row.planner }}</td>
                <td class="mps-pill-cell"><span class="mps-data-pill is-current">本期</span></td>
                <td
                  v-for="(value, wi) in row.current"
                  :key="wi"
                  class="mps-week-cell"
                  :class="weekClass(value, row.previous[wi])"
                >
                  {{ fmtInt(value) }}
                </td>
                <td class="mps-total-cell">{{ fmtInt(row.totalCurrent) }}</td>
                <td
                  rowspan="2"
                  class="mps-vol-cell"
                  :class="{ 'is-high': row.highVol && !row.excluded, 'is-excluded': row.excluded }"
                >
                  <template v-if="row.excluded">不计入</template>
                  <template v-else>{{ row.volatility.toFixed(1) }}%</template>
                </td>
                <td rowspan="2" class="mps-impact-cell">
                  <template v-if="row.excluded">—</template>
                  <template v-else>{{ row.impact.toFixed(2) }} pt</template>
                </td>
                <td rowspan="2" class="mps-ratio-cell">
                  <div :class="row.calcVolRatio >= 0 ? 'text-up' : 'text-down'">
                    {{ fmtSignedPct(row.calcVolRatio) }}
                  </div>
                  <div class="mps-ratio-gap">{{ fmtSignedInt(row.calcGap) }}</div>
                </td>
                <td rowspan="2" class="align-left mps-detail-reason-cell">
                  <span class="mps-select mps-select-sm">
                    <select
                      :value="row.reason"
                      aria-label="原因分析"
                      @change="onReasonChange(row, $event)"
                    >
                      <option value="">请选择原因</option>
                      <option v-for="option in REASON_OPTIONS" :key="option" :value="option">
                        {{ option }}
                      </option>
                    </select>
                  </span>
                  <div v-if="row.reason" class="mps-reason-meta">
                    {{ row.reasonAuthor || '未署名' }} · {{ row.reasonAt || '刚刚' }}
                  </div>
                </td>
                <td rowspan="2" class="align-left mps-note-cell">
                  <textarea
                    v-model="row.note"
                    class="mps-note-input"
                    rows="2"
                    placeholder="填写备注"
                    @blur="onNoteBlur(row)"
                  ></textarea>
                </td>
              </tr>
              <tr class="mps-prev-row">
                <td class="mps-pill-cell"><span class="mps-data-pill">上期</span></td>
                <td v-for="(value, wi) in row.previous" :key="wi" class="mps-week-cell">
                  {{ fmtInt(value) }}
                </td>
                <td class="mps-total-cell">{{ fmtInt(row.totalPrevious) }}</td>
              </tr>
            </template>

            <tr v-if="!pagedRows.length">
              <td colspan="16" class="mps-empty-cell">没有符合条件的明细数据</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mps-detail-toolbar">
        <div class="mps-summary-line">
          <span>共 <b>{{ filtered.length }}</b> 个编码</span>
          <span>
            W1~W4 本期 <b>{{ fmtInt(totals.current) }}</b> / 上期
            <b>{{ fmtInt(totals.previous) }}</b>
          </span>
          <span>对整体影响合计 <b>{{ totals.impact.toFixed(2) }} pt</b></span>
          <span>
            已选原因 <b class="text-up">{{ totals.reasonCount }}</b> 个，高波动未选
            <b class="text-up">{{ totals.highVolEmpty }}</b> 个
          </span>
          <span v-if="totals.excluded">不计入 <b>{{ totals.excluded }}</b> 个</span>
        </div>

        <MpsPagination
          :page="page"
          :page-size="pageSize"
          :total="filtered.length"
          unit="个"
          @update:page="page = $event"
          @update:page-size="pageSize = $event"
        />
      </div>

    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import SectionTitle from './SectionTitle.vue'
import MpsFilterBar from './MpsFilterBar.vue'
import MpsFilterSelect from './MpsFilterSelect.vue'
import MpsPagination from './MpsPagination.vue'
import {
  fmtInt,
  fmtSignedInt,
  fmtWeekDate,
} from '../calc'
import { REASON_OPTIONS } from '../constants'
import { saveVolatilityDetailEdit } from '../mpsApi'
import { showMpsToast } from '../toast'
import { downloadCsvFile } from '../downloadFile'
import type { DetailRow, MpsEntity } from '../types'

const props = defineProps<{
  rows: DetailRow[]
  entity: MpsEntity
  periodDate: string
}>()

defineEmits<{
  (event: 'generate-report'): void
}>()

const productLine = ref('all')
const project = ref('all')
const filterCode = ref('all')
const description = ref('all')
const planner = ref('all')
const volFilter = ref('all')
const reasonFilter = ref('all')
const sortBy = ref('impact_desc')
const page = ref(1)
const pageSize = ref(30)

const applied = reactive({
  productLine: 'all',
  project: 'all',
  code: 'all',
  description: 'all',
  planner: 'all',
  volFilter: 'all',
  reasonFilter: 'all',
  sortBy: 'impact_desc',
})

function applyFilters() {
  applied.productLine = productLine.value
  applied.project = project.value
  applied.code = filterCode.value
  applied.description = description.value
  applied.planner = planner.value
  applied.volFilter = volFilter.value
  applied.reasonFilter = reasonFilter.value
  applied.sortBy = sortBy.value
  page.value = 1
}

function uniqueOptions(values: string[], allLabel: string) {
  const seen = new Set<string>()
  const options = [{ label: allLabel, value: 'all' }]
  for (const value of values) {
    if (!value || seen.has(value)) continue
    seen.add(value)
    options.push({ label: value, value })
  }
  return options
}

const projectFilterOptions = computed(() =>
  uniqueOptions(props.rows.map((row) => row.projectCode), '全部项目'),
)
const codeFilterOptions = computed(() =>
  uniqueOptions(props.rows.map((row) => row.code), '全部编码'),
)
const descriptionFilterOptions = computed(() =>
  uniqueOptions(props.rows.map((row) => row.name), '全部描述'),
)

const lineFilterOptions = computed(() =>
  uniqueOptions(props.rows.map((row) => row.productLine), '全部'),
)
const plannerFilterOptions = computed(() =>
  uniqueOptions(props.rows.map((row) => row.planner), '全部'),
)
const volatilityFilterOptions = [
  { label: '全部', value: 'all' },
  { label: '高波动 ≥10%', value: 'high' },
  { label: '中低波动', value: 'low' },
  { label: '波动为 0%', value: 'zero' },
  { label: '不计入', value: 'excluded' },
]
const reasonFilterOptions = [
  { label: '全部', value: 'all' },
  { label: '已反馈', value: 'filled' },
  { label: '待反馈', value: 'empty' },
  ...REASON_OPTIONS.map((item) => ({ label: item, value: item })),
]
const sortOptions = [
  { label: '影响度（默认）', value: 'impact_desc' },
  { label: '波动率从高到低', value: 'vol_desc' },
  { label: '波动率从低到高', value: 'vol_asc' },
  { label: '本期量从高到低', value: 'current_desc' },
  { label: '编码升序', value: 'code_asc' },
]

const weekHeaders = computed(() => [
  { name: 'W1', date: fmtWeekDate(0, props.periodDate) },
  { name: 'W2', date: fmtWeekDate(1, props.periodDate) },
  { name: 'W3', date: fmtWeekDate(2, props.periodDate) },
  { name: 'W4', date: fmtWeekDate(3, props.periodDate) },
])

const filtered = computed(() => {
  const list = props.rows.filter((row) => {
    if (applied.productLine !== 'all' && row.productLine !== applied.productLine) return false
    if (applied.project !== 'all' && row.projectCode !== applied.project) return false
    if (applied.code !== 'all' && row.code !== applied.code) return false
    if (applied.description !== 'all' && row.name !== applied.description) return false
    if (applied.planner !== 'all' && row.planner !== applied.planner) return false
    if (applied.volFilter === 'high' && (row.excluded || !row.highVol)) return false
    if (applied.volFilter === 'low' && (row.excluded || row.highVol || row.volatility <= 0)) {
      return false
    }
    if (applied.volFilter === 'zero' && (row.excluded || row.volatility !== 0)) return false
    if (applied.volFilter === 'excluded' && !row.excluded) return false
    if (applied.reasonFilter === 'filled' && !row.reason) return false
    if (applied.reasonFilter === 'empty' && row.reason) return false
    if (
      applied.reasonFilter !== 'all' &&
      applied.reasonFilter !== 'filled' &&
      applied.reasonFilter !== 'empty' &&
      row.reason !== applied.reasonFilter
    ) {
      return false
    }
    return true
  })

  return list.sort((a, b) => {
    switch (applied.sortBy) {
      case 'vol_desc': {
        if (Boolean(a.excluded) !== Boolean(b.excluded)) return a.excluded ? 1 : -1
        return b.volatility - a.volatility || b.impact - a.impact
      }
      case 'vol_asc': {
        if (Boolean(a.excluded) !== Boolean(b.excluded)) return a.excluded ? 1 : -1
        return a.volatility - b.volatility || b.impact - a.impact
      }
      case 'current_desc':
        return b.totalCurrent - a.totalCurrent
      case 'code_asc':
        return a.code.localeCompare(b.code)
      default:
        if (Boolean(a.excluded) !== Boolean(b.excluded)) return a.excluded ? 1 : -1
        return b.impact - a.impact
    }
  })
})

const totals = computed(() => {
  let current = 0
  let previous = 0
  let impactCents = 0
  let reasonCount = 0
  let highVolEmpty = 0
  let excluded = 0
  for (const row of filtered.value) {
    current += row.totalCurrent
    previous += row.totalPrevious
    impactCents += Math.round(row.impact * 100)
    if (row.excluded) excluded += 1
    if (row.reason) reasonCount += 1
    else if (row.highVol) highVolEmpty += 1
  }
  return {
    current,
    previous,
    impact: impactCents / 100,
    reasonCount,
    highVolEmpty,
    excluded,
  }
})

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const pagedRows = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filtered.value.slice(start, start + pageSize.value)
})

watch(
  () => [
    applied.productLine,
    applied.project,
    applied.code,
    applied.description,
    applied.planner,
    applied.volFilter,
    applied.reasonFilter,
    applied.sortBy,
    pageSize.value,
  ],
  () => {
    page.value = 1
  },
)

watch(totalPages, (pages) => {
  if (page.value > pages) page.value = pages
})

function resetFilters() {
  productLine.value = 'all'
  project.value = 'all'
  filterCode.value = 'all'
  description.value = 'all'
  planner.value = 'all'
  volFilter.value = 'all'
  reasonFilter.value = 'all'
  sortBy.value = 'impact_desc'
  pageSize.value = 30
  applyFilters()
}

function weekClass(current: number, previous: number) {
  if (current === previous) return ''
  if (previous === 0) return current > 0 ? 'cell-up-soft' : ''
  const ratio = (current - previous) / Math.abs(previous)
  if (ratio > 0.25) return 'cell-up-soft'
  if (ratio < -0.25) return 'cell-down-soft'
  return ''
}

async function onReasonChange(row: DetailRow, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const previous = { reason: row.reason, author: row.reasonAuthor, at: row.reasonAt }
  if (value) {
    row.reason = value
    if (!row.reasonAt) row.reasonAt = nowStamp()
  } else {
    row.reason = ''
    row.reasonAuthor = undefined
    row.reasonAt = undefined
  }
  try {
    await saveVolatilityDetailEdit({
      entity: props.entity,
      periodDate: props.periodDate,
      targetCode: row.code,
      reason: value || null,
      note: row.note ?? '',
    })
  } catch (error) {
    row.reason = previous.reason
    row.reasonAuthor = previous.author
    row.reasonAt = previous.at
    showMpsToast(error instanceof Error ? error.message : '保存失败')
  }
}

async function onNoteBlur(row: DetailRow) {
  try {
    await saveVolatilityDetailEdit({
      entity: props.entity,
      periodDate: props.periodDate,
      targetCode: row.code,
      reason: row.reason || null,
      note: row.note ?? '',
    })
  } catch (error) {
    showMpsToast(error instanceof Error ? error.message : '备注保存失败')
  }
}

function exportDetailCsv() {
  if (!filtered.value.length) {
    showMpsToast('没有可导出的明细')
    return
  }
  const header = [
    '编码', '物料描述', '版本', '产品线', '项目号', '主计划员',
    'W1本期', 'W2本期', 'W3本期', 'W4本期',
    'W1上期', 'W2上期', 'W3上期', 'W4上期',
    '本期合计', '上期合计', '波动率(%)', '对整体影响(pt)',
    '计算量波动比例(%)', '计算量GAP',
    '原因分析', '原因作者', '原因时间', '备注',
  ]
  const rows = filtered.value.map((row) => [
    row.code, row.name, row.version, row.productLine, row.projectCode, row.planner,
    ...row.current, ...row.previous,
    row.totalCurrent, row.totalPrevious,
    row.excluded ? '不计入' : row.volatility,
    row.excluded ? '' : row.impact,
    row.calcVolRatio, row.calcGap,
    row.reason, row.reasonAuthor ?? '', row.reasonAt ?? '', row.note ?? '',
  ])
  downloadCsvFile('波动明细.csv', header, rows)
  showMpsToast(`已导出 ${rows.length} 条波动明细`)
}

function nowStamp() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function fmtSignedPct(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}
</script>
