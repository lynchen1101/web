import { createRouter, createWebHistory } from 'vue-router'
import { checkSession } from './auth'
import { allowEmbedAccess } from './embed'
import { findOperationsPath, homePath } from './navigation'
import Login from './pages/Login.vue'
import ReportList from './pages/ReportList.vue'
import Designer from './pages/Designer.vue'
import Preview from './pages/Preview.vue'
import MpsReport from './pages/MpsReport.vue'
import MaterialReport from './pages/MaterialReport.vue'
import OperationsEntry from './pages/OperationsEntry.vue'
import ProjectPlanReport from './pages/ProjectPlanReport.vue'
import PrRelease from './mpo/pages/PrRelease.vue'
import MrpAccuracy from './mpo/pages/MrpAccuracy.vue'
import CallRelease from './mpo/pages/CallRelease.vue'
import ForecastRelease from './mpo/pages/ForecastRelease.vue'
import PlanWaveRate from './mpo/pages/PlanWaveRate.vue'
import DemandFulfill from './mpo/pages/DemandFulfill.vue'
import CommitAchieve from './mpo/pages/CommitAchieve.vue'
import ManualRp from './mpo/pages/ManualRp.vue'
import Urgent from './mpo/pages/Urgent.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: Login },
    { path: '/ask', component: () => import('./pages/AskData.vue') },
    { path: '/ask/eval', component: () => import('./pages/AskEval.vue') },
    { path: '/semantic', redirect: '/semantic/metrics' },
    { path: '/semantic/metrics', component: () => import('./pages/SemanticMetrics.vue') },
    { path: '/semantic/metrics/:id', component: () => import('./pages/SemanticMetricDetail.vue') },
    { path: '/semantic/releases', component: () => import('./pages/SemanticReleases.vue') },
    { path: '/semantic/glossary', component: () => import('./pages/SemanticGlossary.vue') },
    { path: '/semantic/metadata', component: () => import('./pages/SemanticMetadata.vue') },
    { path: '/semantic/llm', component: () => import('./pages/SemanticLlm.vue') },
    { path: '/semantic/docs', component: () => import('./pages/SemanticDocs.vue') },
    { path: '/mps', component: MpsReport },
    { path: '/operations', component: OperationsEntry },
    { path: '/project-plan', component: ProjectPlanReport },
    { path: '/operations/:id(\\d+)', component: () => import('./pages/OperationsReport.vue') },
    { path: '/operations/screen', component: () => import('./pages/OperationsScreen.vue') },
    { path: '/material', component: MaterialReport },
    { path: '/process', component: () => import('./pages/ProcessReport.vue') },
    { path: '/material-plan/pr', component: PrRelease },
    { path: '/material-plan/mrp-accuracy', component: MrpAccuracy },
    { path: '/material-plan/call', component: CallRelease },
    { path: '/material-plan/forecast', component: ForecastRelease },
    { path: '/material-plan/wave', component: PlanWaveRate },
    { path: '/material-plan/fulfill', component: DemandFulfill },
    { path: '/material-plan/commit', component: CommitAchieve },
    { path: '/material-plan/manual-rp', component: ManualRp },
    { path: '/material-plan/urgent', component: Urgent },
    { path: '/reports', component: ReportList },
    { path: '/reports/params', redirect: '/reports' },
    { path: '/datasources', component: () => import('./pages/DataSources.vue') },
    { path: '/designer/:id', component: Designer },
    { path: '/preview/:id', component: Preview },
  ],
})

router.beforeEach(async (to) => {
  const embedAllowed = allowEmbedAccess(to.path, to.query.embed)
  if (embedAllowed) {
    if (to.path === '/') {
      const operations = await findOperationsPath()
      return { path: operations || '/operations', query: { ...to.query, embed: '1' }, replace: true }
    }
    if (to.query.embed !== '1') {
      return { path: to.path, query: { ...to.query, embed: '1' }, replace: true }
    }
    return true
  }

  const signedIn = checkSession()
  if (to.path === '/login') return signedIn ? homePath() : true
  if (!signedIn) return { path: '/login', query: { redirect: to.fullPath }, replace: true }
  if (to.path === '/') return homePath()
})
