<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NDropdown, useMessage } from 'naive-ui'
import { displayName, logout } from '../auth'
import { isEmbedView } from '../embed'
import { findOperationsPath } from '../navigation'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const collapsed = ref(false)
const operations = ref('')
const leaving = ref(false)
const embed = computed(() => isEmbedView(route.path, route.query.embed))
const screenBoard = computed(() => route.path === '/operations/screen')
const links = computed(() => [
  { label: '智能问数', to: '/ask', icon: 'M5 6h14M5 12h9M5 18h6m8-8 2 2 4-4' },
  { label: '语义层', to: '/semantic/metrics', icon: 'M4 6h16M4 12h10M4 18h7m9-9v10' },
  { label: '运营一致性报表', to: operations.value, icon: 'M4 5h16M4 11h9M4 17h6m4-1 3 3 5-6' },
  { label: '主计划运营指标', to: '/mps', icon: 'M4 19V10m5 9V4m5 15v-7m5 7V7' },
  { label: 'MRP 运营指标', to: '/material', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z' },
  { label: '加工计划运营指标', to: '/process', icon: 'M3 19h18M4 15l6-7 4 4 6-8' },
  { label: '报表管理', to: '/reports', icon: 'M3 4h18v16H3zM3 9h18M9 9v11' },
].filter(item => item.to))
const section = computed(() => links.value.find(item => route.path === item.to)?.label ||
  (route.path === '/reports/params' ? '参数配置'
    : route.path.startsWith('/designer/') ? '报表设计'
      : route.path === '/operations/screen' ? '运营一致性指挥大屏'
        : route.path.startsWith('/operations') ? '运营一致性报表'
          : route.path === '/ask' || route.path === '/ask/eval' ? '智能问数'
            : route.path.startsWith('/semantic') ? '语义层'
              : '报表预览'))

watch(() => route.path, async path => {
  collapsed.value = path.startsWith('/designer/') || window.innerWidth < 540
  if (operations.value && path !== '/reports') return
  try {
    operations.value = await findOperationsPath()
  } catch {
    operations.value = ''
  }
}, { immediate: true })

async function signOut() {
  if (leaving.value) return
  leaving.value = true
  try {
    await logout()
    await router.replace('/login')
  } catch {
    message.error('退出登录失败，请重试')
  } finally {
    leaving.value = false
  }
}
</script>

<template>
  <div class="workspace" :class="{ collapsed, embed }">
    <aside v-if="!embed" class="rail">
      <router-link class="wordmark" to="/reports">
        <b>LY</b><span>链宇技术<small>APS 运营中心</small></span>
      </router-link>
      <nav aria-label="运营报表">
        <small>运营报表</small>
        <router-link v-for="item in links" :key="item.to" :to="item.to" :title="item.label"
          :aria-label="item.label" :class="{ current: item.label === section || (item.to === '/reports' && (route.path.startsWith('/preview/') || route.path.startsWith('/designer/'))) || (item.to === '/semantic/metrics' && route.path.startsWith('/semantic')) }">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="item.icon" /></svg>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>
      <footer>© {{ new Date().getFullYear() }} 链宇技术</footer>
    </aside>
    <div class="work-area">
      <header v-if="!embed" class="topbar app-bar">
        <button class="rail-toggle" :aria-label="collapsed ? '展开导航' : '收起导航'" @click="collapsed = !collapsed">
          <svg viewBox="0 0 24 24"><path d="M3 5h18M3 12h18M3 19h18"/></svg>
        </button>
        <router-link class="home-link" to="/reports">首页</router-link>
        <span class="crumb-sep">/</span>
        <span class="section-label">{{ section }}</span>
        <div id="workspace-actions"></div>
        <n-dropdown trigger="click" :options="[{ label: displayName, key: 'user', disabled: true }, { label: '退出登录', key: 'logout' }]" @select="signOut">
          <button class="profile" :title="displayName" aria-label="用户菜单">{{ displayName?.slice(0,1) }}</button>
        </n-dropdown>
      </header>
      <div v-else id="workspace-actions" class="embed-actions"></div>
      <div class="work-body">
        <router-view v-slot="{ Component }">
          <Transition name="page-fade" mode="out-in">
            <component :is="Component" :key="route.path" :class="{ 'screen-route': screenBoard }" />
          </Transition>
        </router-view>
      </div>
    </div>
  </div>
</template>

<style scoped>
.workspace,.work-area { display:flex; height:100%; min-width:0; min-height:0; }
.work-area { flex:1; flex-direction:column; overflow:hidden; }
.work-body { flex:1; min-height:0; min-width:0; display:flex; flex-direction:column; overflow:hidden; }
.screen-route { flex:1; min-height:0; min-width:0; }
.rail { display:flex; flex-direction:column; flex:none; width:clamp(198px,16vw,238px); padding:20px 13px; background:linear-gradient(163deg,#0e1931,#1b2a49); color:#c3cee2; overflow:auto; }
.rail a { color:inherit; text-decoration:none; display:flex; gap:11px; align-items:center; }
.wordmark { padding:0 7px; font-size:16px; font-weight:650; color:white !important; }
.wordmark b,.topbar .profile { display:grid; place-items:center; width:34px; height:34px; border-radius:10px; color:white; background:linear-gradient(135deg,#3167f6,#6f9aff); box-shadow:0 3px 14px #336cfa45; }
.wordmark small { display:block; font-size:11px; color:#9baeca; font-weight:400; }
nav { flex:1; margin:30px 0; }
nav small, footer { display:block; color:#91a3bf; padding:8px 11px; font-size:11px; }
nav a { height:38px; padding:0 11px; margin-bottom:5px; border-radius:8px; position:relative; }
nav a:last-child { margin-top:20px; }
nav a:hover { background:#ffffff0d; color:white; }
nav a.current { color:white; background:#3063ea38; }
nav a.current::before { content:''; position:absolute; left:0; height:18px; width:3px; border-radius:4px; background:#6391ff; }
svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round; }
footer { border-top:1px solid #ffffff12; padding-top:15px; }
.collapsed .rail { display:none; }
.topbar.app-bar { height:56px; flex:none; padding:0 24px; gap:12px; }
.topbar .rail-toggle { padding:0; display:grid; place-items:center; border:0; color:#77859a; }
.topbar .home-link { color:#8491a5; font-weight:400; }
.section-label { white-space:nowrap; }
#workspace-actions { flex:1; min-width:0; display:flex; align-items:center; gap:10px; overflow-x:auto; scrollbar-width:thin; }
#workspace-actions.embed-actions { flex:none; min-height:0; padding:8px 16px 0; justify-content:flex-end; }
#workspace-actions.embed-actions:empty { display:none; padding:0; }
.page-fade-enter-active { transition:opacity .24s cubic-bezier(.4,0,.2,1), transform .24s cubic-bezier(.4,0,.2,1); }
.page-fade-leave-active { transition:opacity .14s ease-in; }
.page-fade-enter-from { opacity:0; transform:translateY(6px); }
.page-fade-leave-to { opacity:0; }
.topbar .profile { border-radius:50%; border:0; flex:none; padding:0; width:30px; height:30px; box-shadow:none; }
@media(max-width:850px) {
  .rail { width:57px; padding:15px 6px; }
  .rail span,footer,nav small,.home-link,.crumb-sep { display:none; }
  .rail a { justify-content:center; }
  .topbar.app-bar { padding:0 10px; gap:8px; }
}
@media(max-width:580px) { .section-label { display:none; } }
@media print { .rail { display:none; } .workspace,.work-area { display:block; height:auto; overflow:visible; } }
</style>
