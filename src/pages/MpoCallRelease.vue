<template>
  <div class="mpo-pr-page" :class="{ embed, 'hub-light': hubLight }">
    <MpoBoardBack v-if="!embed" />
    <MpoDateOrgQuery
      v-model:start-date="startDate"
      v-model:end-date="endDate"
      v-model:organization-code="organizationCode"
      :org-choices="orgChoices"
      :disabled="loading"
      @search="loadBoard"
    />
    <MpoBoardFirstSkel v-if="!chartsHaveData" title="叫料计划直接释放率" />
    <div
      v-show="chartsHaveData"
      ref="boardRoot"
      class="mpo-board-mount"
      :class="{ 'is-refresh': refreshing, 'is-skeleton': skeleton }"
    ></div>
    <p v-if="message" class="meta mpo-message">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import { MpoDataConfig } from '../mpo/dataConfig'
import { buildCallBoard, callKpiMetaForPeriod } from '../mpo/boardAssemblerCall'
import { callSetsFromDetailRows, type CallModeSet } from '../mpo/callReleaseAdapter'
import { chartOption, mountBoard, type MountedBoard } from '../mpo/boardPanel'
import { useMpoLoadFx } from '../mpo/useMpoLoadFx'
import { mpoPrDefaultRange } from '../mpo/mpoPrDateDefaults'
import { queryParamsFromSearch } from '../mpo/queryParams'
import { useMpoBoardPage } from '../mpo/useMpoBoardPage'
import { useMpoEmbed } from '../mpo/useMpoEmbed'
import { useMpoHubLight } from '../mpo/useMpoHubLight'
import { useMpoHubRefresh } from '../mpo/useMpoHubRefresh'
import MpoBoardBack from '../mpo/components/MpoBoardBack.vue'
import MpoDateOrgQuery from '../mpo/components/MpoDateOrgQuery.vue'
import MpoBoardFirstSkel from '../mpo/components/MpoBoardFirstSkel.vue'
import '../mpo/mpoBoardPage.css'

const route = useRoute()
const embed = useMpoEmbed()
const hubLight = useMpoHubLight()
useMpoBoardPage(embed)

const startDate = ref('')
const endDate = ref('')
const organizationCode = ref('')

function initQueryDates() {
  const q = new URLSearchParams(location.search)
  const p = queryParamsFromSearch(location.search)
  const dr = mpoPrDefaultRange()
  startDate.value = q.has('start_date') ? p.start_date : dr.start_date
  endDate.value = q.has('end_date') ? p.end_date : dr.end_date
  organizationCode.value = p.organization_code || ''
}
initQueryDates()

const orgChoices = ref<string[]>([])
const message = ref('')
const loading = ref(false)
const boardRoot = ref<HTMLElement | null>(null)
const { skeleton, refreshing, chartsHaveData, beginLoad, endLoad, markHasData } = useMpoLoadFx()

function mergeOrgChoices(rows: Record<string, unknown>[]) {
  const extra = (rows || [])
    .map((r) => String(r.organization_code || '').trim())
    .filter(Boolean)
  if (!extra.length) return
  orgChoices.value = [...new Set([...orgChoices.value, ...extra])].sort((a, b) => a.localeCompare(b))
}
let mounted: MountedBoard | null = null
let callSets: Record<string, CallModeSet> = {}
let activeMode = 'DUN-WEEK'
let callControlsWired = false
let loadSeq = 0

function runBody() {
  const body: Record<string, string> = { start_date: startDate.value, end_date: endDate.value }
  if (organizationCode.value) body.organization_code = organizationCode.value
  return body
}

function updateHead(kpi: string, meta: string) {
  const root = boardRoot.value
  if (!root) return
  const val = root.querySelector('.value')
  const metaEl = root.querySelector('.topbar .meta')
  if (val) val.textContent = kpi
  if (metaEl) metaEl.textContent = meta
}

async function applyMode(mode: string) {
  const set = callSets[mode]
  const root = boardRoot.value
  if (!set || !root) return
  activeMode = mode
  const spec = buildCallBoard(callSets, mode)
  const blockHead = root.querySelector('.block-head')
  if (blockHead && spec.charts?.[0]) {
    blockHead.innerHTML = `<h2>${spec.charts[0].title}</h2>${spec.charts[0].tools || ''}`
  }
  const chartEl = root.querySelector('[data-chart-id="0"]') as HTMLElement | null
  if (chartEl) {
    const echarts = await import('echarts')
    const inst = echarts.getInstanceByDom(chartEl) ?? echarts.init(chartEl)
    inst.setOption(
      chartOption({
        color: '#3dd68c',
        categories: set.categories,
        data: set.data.map((v) => (v == null ? 0 : v)),
        min: set.min,
        max: set.max,
      }),
      true,
    )
    inst.resize()
  }
  const sel = root.querySelector('select[data-call-period]') as HTMLSelectElement | null
  if (sel) {
    sel.value = set.categories[set.categories.length - 1] || ''
    const { kpi, meta } = callKpiMetaForPeriod(set, sel.value)
    updateHead(kpi, meta)
  }
}

function ensureCallControls() {
  const root = boardRoot.value
  if (!root || callControlsWired) return
  callControlsWired = true
  root.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('[data-call-modes] button[data-mode]')
    if (!btn) return
    const mode = (btn as HTMLElement).dataset.mode
    if (!mode || !callSets[mode]) return
    root.querySelectorAll('[data-call-modes] button[data-mode]').forEach((b) => {
      b.classList.toggle('on', (b as HTMLElement).dataset.mode === mode)
    })
    void applyMode(mode)
  })
  root.addEventListener('change', (e) => {
    const sel = e.target as HTMLSelectElement
    if (!sel.matches('select[data-call-period]')) return
    const set = callSets[activeMode]
    if (!set) return
    const { kpi, meta } = callKpiMetaForPeriod(set, sel.value)
    updateHead(kpi, meta)
  })
}

async function loadBoard() {
  message.value = ''
  if (!startDate.value || !endDate.value) {
    message.value = '请先选择开始与结束日期'
    return
  }
  const seq = ++loadSeq
  loading.value = true
  beginLoad()
  try {
    const { rows } = await api.runDataset(MpoDataConfig.datasets.call, {}, runBody())
    if (seq !== loadSeq) return
    mergeOrgChoices(rows || [])
    const nextSets = callSetsFromDetailRows(rows || [])
    const root = boardRoot.value
    if (!root) return
    if (!Object.keys(nextSets).length || !nextSets['DUN-WEEK']?.categories.length) {
      message.value = '当前日期区间与组织下无叫料释放率数据'
      mounted?.dispose()
      mounted = null
      chartsHaveData.value = true
      await nextTick()
      root.innerHTML = '<section class="panel"><p class="note">当前日期区间与组织下无叫料释放率数据</p></section>'
      markHasData()
      return
    }
    callSets = nextSets
    activeMode = callSets[activeMode] ? activeMode : 'DUN-WEEK'
    const spec = buildCallBoard(callSets, activeMode)
    if (mounted) {
      await mounted.update(spec)
    } else {
      chartsHaveData.value = true
      await nextTick()
      mounted = mountBoard(root, spec)
      await mounted.whenReady()
    }
    ensureCallControls()
    await applyMode(activeMode)
    markHasData()
  } catch (e) {
    if (seq !== loadSeq) return
    message.value = '加载失败：' + (e instanceof Error ? e.message : String(e))
    endLoad()
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

async function loadOrgChoices() {
  const orgId = MpoDataConfig.datasets.call_orgs
  if (!orgId) return
  try {
    const { rows } = await api.runDataset(orgId, {})
    orgChoices.value = (rows || [])
      .map((r) => String((r as Record<string, unknown>).organization_code || '').trim())
      .filter(Boolean)
  } catch (e) {
    console.warn('组织列表加载失败', e)
  }
}

useMpoHubRefresh(() => loadBoard())

onMounted(async () => {
  await loadOrgChoices()
  await nextTick()
  await loadBoard()
})

onBeforeUnmount(() => {
  mounted?.dispose()
})
</script>

<style scoped>
.mpo-message {
  margin: 0;
  padding: 12px 20px;
  font-size: 12px;
  color: #8c9ab5;
}
</style>