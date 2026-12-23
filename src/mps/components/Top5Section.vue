<template>
  <section id="vol-top5" class="mps-section mps-anchor-section">
    <SectionTitle title="三、各产品线高波动项目 TOP5">
      <template #actions>
        <button type="button" class="mps-btn-ghost" @click="exportTop5Csv">导出 Excel 明细</button>
      </template>
    </SectionTitle>

    <div class="mps-alert-banner">
      <span class="mps-alert-text">原因待反馈</span>
      <strong class="mps-alert-big is-up">{{ alertStats.pending }}</strong>
      <span class="mps-alert-sep">/ 总数</span>
      <strong class="mps-alert-big is-navy">{{ alertStats.total }}</strong>
      <span class="mps-alert-feedback">已反馈 <b>{{ alertStats.feedback }}</b> 个</span>
    </div>

    <div class="mps-table-card">
      <div class="mps-table-scroll">
        <table class="mps-table mps-top5-table">
          <colgroup>
            <col style="width: 34px" />
            <col style="width: 72px" />
            <col style="width: 66px" />
            <col style="width: 58px" />
            <col style="width: 62px" />
            <col style="width: 44px" />
            <col style="width: 72px" />
            <col style="width: 72px" />
            <col style="width: 72px" />
            <col style="width: 80px" />
            <col style="width: 70px" />
            <col style="width: 66px" />
            <col style="width: 80px" />
            <col style="width: 108px" />
            <col style="width: 168px" />
          </colgroup>
          <thead>
            <tr>
              <th>#</th>
              <th>项目号</th>
              <th>产品线</th>
              <th>主计划员</th>
              <th><span class="mps-th-stack">高波动 /<br />物料数</span></th>
              <th>数据</th>
              <th v-for="week in weekHeaders" :key="week.name">
                <span class="mps-th-week">{{ week.name }}</span>
                <span class="mps-th-sub">{{ week.date }}</span>
              </th>
              <th>三周量合计</th>
              <th><span class="mps-th-stack">项目加权<br />波动率</span></th>
              <th><span class="mps-th-stack">对整体<br />影响</span></th>
              <th><span class="mps-th-stack">计算量<br />波动比例</span></th>
              <th>影响最大物料</th>
              <th>原因分析</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(entry, index) in pagedEntries" :key="entry.project.id">
              <tr
                v-if="index === 0 || pagedEntries[index - 1].group.productLine !== entry.group.productLine"
                class="mps-group-row"
              >
                <td colspan="15">
                  <div class="mps-group-summary">
                    <span
                      class="mps-line-chip"
                      :style="{ background: LINE_COLORS[entry.group.productLine] || '#3568ef' }"
                    >
                      {{ entry.group.productLine }}
                    </span>
                    <span>
                      入园项目 <b>{{ entry.summary.enteredProjects }}</b> 个（项目下物料
                      <b>{{ entry.summary.materialCount }}</b> 条，其中高波动
                      <b>{{ entry.summary.highVolCount }}</b> 条），合计拉高整体
                      <b class="text-up">{{ entry.summary.totalImpact.toFixed(2) }} pt</b>；
                      已全部列出
                    </span>
                  </div>
                </td>
              </tr>

              <tr class="mps-current-row">
                <td rowspan="2" class="mps-row-num">{{ entry.localIndex }}</td>
                <td rowspan="2" class="mps-project-code">{{ entry.project.code }}</td>
                <td rowspan="2">{{ entry.project.productLine }}</td>
                <td rowspan="2">{{ entry.project.planner }}</td>
                <td rowspan="2" class="mps-high-cell">
                  <span class="text-up">{{ entry.project.highVolMaterials }}</span>
                  / {{ entry.project.materialCount }}
                </td>
                <td class="mps-pill-cell"><span class="mps-data-pill is-current">本期</span></td>
                <td
                  v-for="(week, wi) in entry.project.weeks"
                  :key="wi"
                  class="mps-week-cell"
                  :class="weekClass(week)"
                >
                  {{ fmtInt(week.current) }}
                </td>
                <td class="mps-total-cell">{{ fmtInt(entry.project.currentTotal) }}</td>
                <td rowspan="2" class="mps-vol-cell">{{ entry.project.weightedVolatility.toFixed(1) }}%</td>
                <td rowspan="2" class="mps-impact-cell">{{ entry.project.impact.toFixed(2) }} pt</td>
                <td
                  rowspan="2"
                  class="mps-ratio-cell"
                  :class="entry.project.calcVolRatio >= 0 ? 'text-up' : 'text-down'"
                >
                  {{ fmtSignedPct(entry.project.calcVolRatio) }}
                </td>
                <td rowspan="2" class="mps-key-material">{{ entry.project.keyMaterial }}</td>
                <td rowspan="2" class="mps-reason-cell align-left">
                  <input
                    class="mps-reason-input"
                    :value="reasonDraft[entry.project.id] ?? ''"
                    placeholder="填写波动原因，失焦自动保存"
                    :disabled="savingIds[entry.project.id]"
                    @input="onReasonInput(entry.project.id, $event)"
                    @blur="onReasonBlur(entry.project)"
                  />
                  <div
                    v-if="(reasonDraft[entry.project.id] ?? '') && entry.project.reasonAt"
                    class="mps-reason-meta"
                  >
                    {{ entry.project.reasonAuthor || '未署名' }} · {{ entry.project.reasonAt }}
                  </div>
                </td>
              </tr>
              <tr class="mps-prev-row">
                <td class="mps-pill-cell"><span class="mps-data-pill">上期</span></td>
                <td v-for="(week, wi) in entry.project.weeks" :key="wi" class="mps-week-cell">
                  {{ fmtInt(week.previous) }}
                </td>
                <td class="mps-total-cell">
                  <div>{{ fmtInt(entry.project.previousTotal) }}</div>
                  <div
                    class="mps-total-delta"
                    :class="totalDelta(entry.project) > 0 ? 'text-up' : 'text-down'"
                  >
                    {{ totalDelta(entry.project) > 0 ? '▲' : '▼' }}
                    {{ fmtInt(Math.abs(totalDelta(entry.project))) }}
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <div class="mps-table-footer">
        <span>共 {{ total }} 个项目</span>
        <MpsPagination
          :page="page"
          :page-size="pageSize"
          :total="total"
          @update:page="page = $event"
          @update:page-size="pageSize = $event"
        />
      </div>
    </div>


  </section>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import SectionTitle from './SectionTitle.vue'
import MpsPagination from './MpsPagination.vue'
import { compareCell, fmtInt, fmtWeekDate, parseNumber } from '../calc'
import { LINE_COLORS } from '../constants'
import { deleteReasonEdit, saveReasonEdit } from '../mpsApi'
import { showMpsToast } from '../toast'
import { downloadCsvFile } from '../downloadFile'
import type { MpsEntity, ProjectWeekPair, TopGroup, TopProject } from '../types'
import { usePagination } from '../usePagination'

const props = defineProps<{
  groups: TopGroup[]
  entity: MpsEntity
  periodDate: string
}>()

const flatProjects = computed(() =>
  props.groups.flatMap((group) =>
    group.projects.map((project, index) => ({ project, group, localIndex: index + 1 })),
  ),
)
const { page, pageSize, total, paged } = usePagination(flatProjects)

interface ResolvedGroupSummary {
  enteredProjects: number
  materialCount: number
  highVolCount: number
  totalImpact: number
}

function resolveGroupSummary(group: TopGroup): ResolvedGroupSummary {
  // 所有汇总值均按当前实际返回的项目行动态计算，不使用静态汇总字段
  const projects = group.projects ?? []
  const enteredProjects = projects.length
  const materialCount = projects.reduce((sum, item) => sum + parseNumber(item.materialCount), 0)
  const highVolCount = projects.reduce((sum, item) => sum + parseNumber(item.highVolMaterials), 0)
  const totalImpact = Number(
    projects.reduce((sum, item) => sum + parseNumber(item.impact), 0).toFixed(2),
  )
  return {
    enteredProjects,
    materialCount,
    highVolCount,
    totalImpact,
  }
}
const pagedEntries = computed(() =>
  paged.value.map((entry) => ({
    ...entry,
    summary: resolveGroupSummary(entry.group),
  })),
)

const alertStats = computed(() => {
  const projects = flatProjects.value.map((entry) => entry.project)
  const feedback = projects.filter((project) => (project.reason ?? '').trim().length > 0).length
  return { total: projects.length, feedback, pending: projects.length - feedback }
})

const reasonDraft = reactive<Record<number, string>>({})
const savingIds = reactive<Record<number, boolean>>({})

watch(
  () => props.groups,
  (groups) => {
    for (const group of groups) {
      for (const project of group.projects) {
        reasonDraft[project.id] = project.reason ?? ''
      }
    }
  },
  { immediate: true },
)

const weekHeaders = computed(() => [
  { name: 'W1', date: fmtWeekDate(0, props.periodDate) },
  { name: 'W2', date: fmtWeekDate(1, props.periodDate) },
  { name: 'W3', date: fmtWeekDate(2, props.periodDate) },
])

function onReasonInput(id: number, event: Event) {
  reasonDraft[id] = (event.target as HTMLInputElement).value
}

async function onReasonBlur(project: TopProject) {
  const next = (reasonDraft[project.id] ?? '').trim()
  const previous = project.reason ?? ''
  if (next === previous) return
  savingIds[project.id] = true
  try {
    if (!next) {
      await deleteReasonEdit({
        scopeType: 'project',
        entity: props.entity,
        periodDate: props.periodDate,
        targetCode: project.code,
      })
      project.reason = ''
      project.reasonAuthor = undefined
      project.reasonAt = undefined
    } else {
      await saveReasonEdit({
        scopeType: 'project',
        entity: props.entity,
        periodDate: props.periodDate,
        targetCode: project.code,
        reason: next,
        note: null,
      })
      project.reason = next
      project.reasonAuthor = '未署名'
      project.reasonAt = nowStamp()
    }
    showMpsToast(next ? '原因已保存' : '原因已清除')
  } catch (error) {
    reasonDraft[project.id] = previous
    const message = error instanceof Error ? error.message : '保存失败'
    if (!message.includes('未找到对应的人工编辑记录')) {
      showMpsToast(message)
    }
  } finally {
    savingIds[project.id] = false
  }
}

function exportTop5Csv() {
  if (!flatProjects.value.length) {
    showMpsToast('没有可导出的项目')
    return
  }
  const header = [
    '产品线', '项目号', '主计划员', '高波动物料数', '物料数',
    'W1本期', 'W2本期', 'W3本期', '三周量本期',
    'W1上期', 'W2上期', 'W3上期', '三周量上期',
    '项目加权波动率(%)', '对整体影响(pt)', '计算量波动比例(%)',
    '影响最大物料', '原因分析', '原因作者', '原因时间',
  ]
  const rows = flatProjects.value.map(({ project }) => {
    const weeks = project.weeks ?? []
    const current = weeks.map((week) => week.current)
    const previous = weeks.map((week) => week.previous)
    const reason = (reasonDraft[project.id] ?? project.reason ?? '').trim()
    return [
      project.productLine, project.code, project.planner, project.highVolMaterials, project.materialCount,
      current[0] ?? 0, current[1] ?? 0, current[2] ?? 0, project.currentTotal,
      previous[0] ?? 0, previous[1] ?? 0, previous[2] ?? 0, project.previousTotal,
      project.weightedVolatility, project.impact, project.calcVolRatio,
      project.keyMaterial ?? '', reason, project.reasonAuthor ?? '', project.reasonAt ?? '',
    ]
  })
  downloadCsvFile('高波动项目TOP5明细.csv', header, rows)
  showMpsToast(`已导出 ${rows.length} 个项目`)
}

function nowStamp() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function weekClass(week: ProjectWeekPair) {
  const trend = compareCell(week.current, week.previous)
  if (trend === 'up') return 'cell-up'
  if (trend === 'down') return 'cell-down'
  return ''
}

function totalDelta(project: TopProject) {
  return project.currentTotal - project.previousTotal
}

function fmtSignedPct(value: number) {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}
</script>
