import { createRouter, createWebHistory } from 'vue-router'
import { checkSession } from './auth'
import { homePath } from './navigation'
import Login from './pages/Login.vue'
import ReportList from './pages/ReportList.vue'
import Designer from './pages/Designer.vue'
import Preview from './pages/Preview.vue'
import MpsReport from './pages/MpsReport.vue'
import Board from './pages/Board.vue'
import MpoPrRelease from './pages/MpoPrRelease.vue'
import MpoMrpAccuracy from './pages/MpoMrpAccuracy.vue'
import MpoCallRelease from './pages/MpoCallRelease.vue'
import MpoForecastRelease from './pages/MpoForecastRelease.vue'
import MpoPlanWaveRate from './pages/MpoPlanWaveRate.vue'
import MpoDemandFulfill from './pages/MpoDemandFulfill.vue'
import MpoCommitAchieve from './pages/MpoCommitAchieve.vue'
import MpoManualRp from './pages/MpoManualRp.vue'
import MpoUrgent from './pages/MpoUrgent.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: Login },
    { path: '/mps', component: MpsReport },
    { path: '/operations/:id(\\d+)', component: () => import('./pages/OperationsReport.vue') },
    { path: '/material', component: Board },
    { path: '/process', component: () => import('./pages/ProcessReport.vue') },
    { path: '/material-plan/pr', component: MpoPrRelease },
    { path: '/material-plan/mrp-accuracy', component: MpoMrpAccuracy },
    { path: '/material-plan/call', component: MpoCallRelease },
    { path: '/material-plan/forecast', component: MpoForecastRelease },
    { path: '/material-plan/wave', component: MpoPlanWaveRate },
    { path: '/material-plan/fulfill', component: MpoDemandFulfill },
    { path: '/material-plan/commit', component: MpoCommitAchieve },
    { path: '/material-plan/manual-rp', component: MpoManualRp },
    { path: '/material-plan/urgent', component: MpoUrgent },
    { path: '/reports', component: ReportList },
    { path: '/designer/:id', component: Designer },
    { path: '/preview/:id', component: Preview },
  ],
})

router.beforeEach(async (to) => {
  const signedIn = checkSession()
  if (to.path === '/login') return signedIn ? homePath() : true
  if (!signedIn) return { path: '/login', query: { redirect: to.fullPath }, replace: true }
  if (to.path === '/') return homePath()
})