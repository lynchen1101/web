import { createRouter, createWebHistory } from 'vue-router'
import ReportList from './pages/ReportList.vue'
import Designer from './pages/Designer.vue'
import Preview from './pages/Preview.vue'
import MpsReport from './pages/MpsReport.vue'
import { checkSession } from './auth'
import { homePath } from './navigation'
import Login from './pages/Login.vue'
import Board from './pages/Board.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: Login },
    { path: '/mps', component: MpsReport },
    { path: '/operations/:id(\\d+)', component: () => import('./pages/OperationsReport.vue') },
    { path: '/material', component: Board },
    { path: '/process', component: () => import('./pages/ProcessReport.vue') },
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
