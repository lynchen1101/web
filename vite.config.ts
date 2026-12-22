import type { Connect } from 'vite'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { mockApiPlugin } from './mock/devApi'

// 本地开发默认把 /api 代理到线上。需要 mock 时设置 VITE_USE_MOCK=1 后重启。
const useMock = process.env.VITE_USE_MOCK === '1'

/** 不改 public 下 html：开发/预览时将已迁 Vue 的看板页 302 到对应路由 */
const MPO_VUE_REDIRECTS: Record<string, string> = {
  '/material-plan-ops/pr.html': '/material-plan/pr',
  '/material-plan-ops/mrp-accuracy.html': '/material-plan/mrp-accuracy',
  '/material-plan-ops/call.html': '/material-plan/call',
  '/material-plan-ops/forecast.html': '/material-plan/forecast',
  '/material-plan-ops/wave.html': '/material-plan/wave',
  '/material-plan-ops/fulfill.html': '/material-plan/fulfill',
  '/material-plan-ops/commit.html': '/material-plan/commit',
  '/material-plan-ops/manual-rp.html': '/material-plan/manual-rp',
  '/material-plan-ops/urgent.html': '/material-plan/urgent',
}

function mpoVuePageRedirect(): Plugin {
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const raw = req.url || ''
    const pathOnly = raw.split('?')[0]
    const target = MPO_VUE_REDIRECTS[pathOnly]
    if (!target) return next()
    const q = new URLSearchParams(raw.includes('?') ? raw.split('?')[1] : '')
    if (!q.has('embed')) q.set('embed', '1')
    const location = `${target}?${q.toString()}`
    res.statusCode = 302
    res.setHeader('Location', location)
    res.end()
  }
  return {
    name: 'mpo-vue-page-redirect',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}

export default defineConfig({
  plugins: [vue(), mpoVuePageRedirect(), useMock ? mockApiPlugin() : null].filter(Boolean),
  server: {
    // true：同时提供本机与局域网访问；勿用 localhost（部分 Windows 仅解析到不可用的 [::1]）。
    host: true,
    port: 5173,
    proxy: useMock
      ? undefined
      : {
          '/api': {
            target: process.env.VITE_API_TARGET || 'http://172.16.0.4:30549',
            configure(proxy) {
              proxy.on('proxyReq', (proxyReq) => {
                proxyReq.removeHeader('origin')
              })
            },
          },
        },
  },
})