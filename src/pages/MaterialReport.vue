<script setup lang="ts">
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { notifyEmbedReady } from '../embed'
import PrRelease from '../mpo/pages/PrRelease.vue'
import ForecastRelease from '../mpo/pages/ForecastRelease.vue'
import CallRelease from '../mpo/pages/CallRelease.vue'
import Urgent from '../mpo/pages/Urgent.vue'
import PlanWaveRate from '../mpo/pages/PlanWaveRate.vue'
import DemandFulfill from '../mpo/pages/DemandFulfill.vue'
import CommitAchieve from '../mpo/pages/CommitAchieve.vue'
import ManualRp from '../mpo/pages/ManualRp.vue'
import MrpAccuracy from '../mpo/pages/MrpAccuracy.vue'
import '../mps/mps.css'
import '../mpo/mpoMaterialHub.css'
import '../mpo/hub-light.css'

const TAB_ENTRIES = [
  { key: 'pr', label: '1.PR直接释放率' },
  { key: 'forecast', label: '2.物料预测直接释放率' },
  { key: 'call', label: '3.叫料计划直接释放率' },
  { key: 'urgent', label: '4.急单数量' },
  { key: 'wave', label: '5.物料计划波动率' },
  { key: 'fulfill', label: '6.物料需求满足率' },
  { key: 'commit', label: '7.物料承诺达成率' },
  { key: 'manual-rp', label: '8.手工PR统计' },
  { key: 'mrp-accuracy', label: '9.物料计划准确率' },
] as const

type TabKey = (typeof TAB_ENTRIES)[number]['key']

const LEGACY_TAB: Record<string, TabKey> = {
  'pr.html': 'pr',
  'forecast.html': 'forecast',
  'call.html': 'call',
  'urgent.html': 'urgent',
  'wave.html': 'wave',
  'fulfill.html': 'fulfill',
  'commit.html': 'commit',
  'manual-rp.html': 'manual-rp',
  'mrp-accuracy.html': 'mrp-accuracy',
}

provide('mpoHubEmbed', true)
provide('mpoHubTheme', 'mps')
const refreshToken = ref(0)
provide('mpoHubRefreshKey', refreshToken)

const route = useRoute()
const router = useRouter()
const refreshing = ref(false)

function normalizeTab(raw: string): TabKey {
  const trimmed = raw.trim()
  if (!trimmed) return 'pr'
  const legacy = LEGACY_TAB[trimmed]
  if (legacy) return legacy
  const bare = trimmed.replace(/\.html$/i, '')
  return TAB_ENTRIES.some((t) => t.key === bare) ? (bare as TabKey) : 'pr'
}

const activeTab = computed<TabKey>(() => normalizeTab(String(route.query.tab ?? '')))

watch(
  () => route.query.tab,
  (value) => {
    const normalized = normalizeTab(String(value ?? ''))
    if (String(value ?? '') !== normalized) {
      router.replace({ path: '/material', query: { ...route.query, tab: normalized } })
    }
  },
  { immediate: true },
)

function onTabChange(key: TabKey) {
  if (key === activeTab.value) return
  router.replace({ path: '/material', query: { ...route.query, tab: key } })
}

function onRefresh() {
  if (refreshing.value) return
  refreshing.value = true
  refreshToken.value += 1
  window.setTimeout(() => {
    refreshing.value = false
  }, 800)
}

onMounted(() => {
  requestAnimationFrame(() => notifyEmbedReady('/material'))
})
</script>

<template>
  <div class="mps-page mpo-material-hub">
    <div v-if="refreshing" class="mps-refresh-progress" role="progressbar" aria-label="正在刷新数据" />
    <div class="mps-shell">
      <header class="mps-header">
        <div class="report-heading">
          <div>
            <h1>物料计划运营看板</h1>
            <p>跟踪物料计划释放、需求满足与承诺达成情况。</p>
          </div>
        </div>
        <Teleport defer to="#workspace-actions">
          <span class="spacer"></span>
          <button type="button" class="mps-btn-outline" :disabled="refreshing" @click="onRefresh">刷新数据</button>
        </Teleport>
      </header>

      <div class="mps-tabs-wrap">
        <nav class="mps-tabs" role="tablist" aria-label="物料计划指标">
          <button
            v-for="entry in TAB_ENTRIES"
            :key="entry.key"
            type="button"
            role="tab"
            class="mps-tab"
            :class="{ active: activeTab === entry.key }"
            :aria-selected="activeTab === entry.key"
            @click="onTabChange(entry.key)"
          >
            {{ entry.label }}
          </button>
        </nav>
      </div>

      <div class="mpo-hub-body">
        <Transition name="mpo-tab-fade" mode="out-in">
          <PrRelease v-if="activeTab === 'pr'" key="pr" />
          <ForecastRelease v-else-if="activeTab === 'forecast'" key="forecast" />
          <CallRelease v-else-if="activeTab === 'call'" key="call" />
          <Urgent v-else-if="activeTab === 'urgent'" key="urgent" />
          <PlanWaveRate v-else-if="activeTab === 'wave'" key="wave" />
          <DemandFulfill v-else-if="activeTab === 'fulfill'" key="fulfill" />
          <CommitAchieve v-else-if="activeTab === 'commit'" key="commit" />
          <ManualRp v-else-if="activeTab === 'manual-rp'" key="manual-rp" />
          <MrpAccuracy v-else-if="activeTab === 'mrp-accuracy'" key="mrp-accuracy" />
        </Transition>
      </div>
    </div>
  </div>
</template>