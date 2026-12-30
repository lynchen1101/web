<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { login } from '../auth'
import { homePath } from '../navigation'

const route = useRoute()
const router = useRouter()
const pending = ref(false)
const error = ref('')
const visible = ref(false)
const remember = ref(false)
const help = ref(false)

async function submit() {
  if (pending.value) return
  error.value = ''
  pending.value = true
  try {
    login(remember.value)
    const target = route.query.redirect
    const safe = typeof target === 'string' && /^\/(reports|mps|material|process|ask(?:\/eval)?|semantic(?:\/metrics(?:\/[a-z0-9_]+)?|\/releases|\/glossary|\/metadata|\/llm|\/docs)?|operations\/screen|(?:operations|designer|preview)\/\d+)(?:[?#]|$)/.test(target)
    await router.replace(safe ? target : await homePath())
  } catch {
    error.value = '无法进入平台，请检查浏览器是否允许本地存储'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="login">
    <section class="intro">
      <div class="identity">
        <strong>LY</strong>
        <div>链宇技术<small>APS 供应链计划管理平台</small></div>
      </div>
      <div class="story">
        <h1>让计划更准<br />让交付更稳</h1>
        <p>从报表设计到主计划分析，集中查看生产计划、物料需求与交付进度。</p>
        <ul>
          <li>连接业务数据，灵活配置报表</li>
          <li>跟踪计划波动，识别交付风险</li>
          <li>按需筛选明细，导出分析结果</li>
        </ul>
      </div>
      <small>© {{ new Date().getFullYear() }} 链宇技术 · 报表管理平台</small>
    </section>
    <section class="access">
      <form @submit.prevent="submit" novalidate>
        <h2>欢迎登录</h2>
        <p>请登录企业报表管理平台</p>
        <label for="account">账号</label>
        <div class="field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
          <input id="account" autocomplete="off" placeholder="请输入工号或邮箱" />
        </div>
        <label for="password">密码</label>
        <div class="field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/></svg>
          <input id="password" :type="visible ? 'text' : 'password'" autocomplete="off" placeholder="请输入密码" />
          <button type="button" :aria-label="visible ? '隐藏密码' : '显示密码'" @click="visible = !visible">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/><path v-if="visible" d="M3 3L21 21"/></svg>
          </button>
        </div>
        <div class="options">
          <label><input v-model="remember" type="checkbox" />7 天内免登录</label>
          <button type="button" :aria-expanded="help" @click="help = !help">忘记密码？</button>
        </div>
        <p v-if="help" class="help">当前无需密码，直接点击登录即可。</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <button class="submit" :disabled="pending">{{ pending ? '登录中…' : '登录' }}</button>
        <div class="alternatives">
          <span>其他登录方式</span>
          <div class="methods">
            <button type="button" disabled title="微信登录暂未开放" aria-label="微信登录暂未开放">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 8a7 6 0 1 0-11 7l-1 3 4-2h1"/><path d="M21 18l1 3-4-1a6 5 0 1 1 3-2Z"/><path d="M6 9h.5m4 0h.5m3 5h.5m3 0h.5"/></svg>
            </button>
            <button type="button" disabled title="扫码登录暂未开放" aria-label="扫码登录暂未开放">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4m-7-1v1m7-7v1"/></svg>
            </button>
            <button type="button" disabled title="企业单点登录暂未开放" aria-label="企业单点登录暂未开放">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM8 12l3 3 5-6"/></svg>
            </button>
          </div>
          演示模式下可留空账号和密码，直接登录。
        </div>
      </form>
    </section>
  </main>
</template>

<style scoped>
.login { min-height: 100dvh; display: grid; grid-template-columns: 52% 48%; background: #fff; font-size: 14px; color: #182538; }
.intro { display: flex; flex-direction: column; justify-content: space-between; padding: 7vh 4vw; gap: 42px; color: white;
  background: radial-gradient(circle at 84% 10%, #ffffff42, transparent 24%),
    radial-gradient(circle at 14% 93%, #80c7ff47, transparent 22%), linear-gradient(145deg,#112f69,#204fd9 52%,#306bff); }
.identity { display:flex; gap:12px; align-items:center; font-weight:700; font-size:19px; }
.identity strong { display:grid; place-items:center; width:42px; height:42px; border:1px solid #ffffff57; background:#ffffff21; border-radius:11px; }
small { display:block; color:#d3e3ff; font-size:12px; font-weight:400; }
h1 { font-size:clamp(36px,3vw,54px); line-height:1.32; margin:0; }
.story p { max-width:440px; font-size:16px; color:#e0eaff; line-height:1.9; margin:18px 0 34px; }
ul { padding:0; list-style:none; margin:0; }
li { display:flex; gap:12px; align-items:center; margin-top:15px; }
li::before { content:'✓'; display:grid; place-items:center; width:20px; height:20px; background:#ffffff21; border:1px solid #ffffff36; border-radius:50%; font-size:12px; }
.access { display:grid; place-items:center; padding:48px 7%; }
form { width:min(100%,400px); }
h2 { font-size:28px; margin:0; }
p { margin:6px 0 32px; color:#657489; }
button { display:grid; place-items:center; border:none; padding:0; background:transparent; color:inherit; }
label { font-size:14px; color:#445268; }
.field { display:flex; align-items:center; gap:10px; background:#fafbfd; border:1px solid #dfe5ee; border-radius:10px; margin:8px 0 20px; padding:0 14px; height:48px; color:#8492a6; }
.field:focus-within { border-color:#3568ef; box-shadow:0 0 0 3px #3568ef17; }
.field input { min-width:0; height:100%; padding:0; background:transparent; border:0; outline:none; }
input::placeholder { color:#97a4b6; }
svg { width:18px; height:18px; flex:none; stroke:currentColor; stroke-width:1.6; fill:none; stroke-linecap:round; stroke-linejoin:round; }
.options { display:flex; align-items:center; justify-content:space-between; margin:-6px 0 18px; color:#275be0; }
.options label { flex-direction:row; align-items:center; gap:8px; cursor:pointer; }
.options input { width:16px; height:16px; min-height:0; accent-color:#265ce6; margin:0; }
.help { margin:0 0 12px; font-size:13px; }
.alternatives { margin-top:28px; text-align:center; color:#758398; font-size:12px; }
.alternatives span,.methods { display:flex; align-items:center; justify-content:center; gap:14px; }
.alternatives span::before,.alternatives span::after { content:''; flex:1; height:1px; background:#edf0f5; }
.methods { margin:16px 0 28px; }
.methods button { width:46px; height:46px; color:#586478; border:1px solid #e7ebf2; border-radius:12px; background:#fff; }
.submit { width:100%; height:48px; color:white; background:linear-gradient(110deg,#326bfa,#214dd7); border-radius:10px; font-size:16px; font-weight:650; letter-spacing:.25em; box-shadow:0 6px 14px #2359e538; }
.submit:hover { filter:brightness(1.06); }
[role=alert] { color:#b42318; }
@media(max-width:760px) {
  .login { grid-template-columns:100%; grid-template-rows:auto 1fr; }
  .intro { padding:28px 7%; }
  .story,.intro > small { display:none; }
}
</style>
