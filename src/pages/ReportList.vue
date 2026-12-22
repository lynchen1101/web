<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NButton, NDropdown, NInput, NModal, NPagination, NSelect, type DropdownOption } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { boardEntry, boardHref, isBoard } from '../reportKind'
import PageSpin from '../components/PageSpin.vue'
import type { Category, ReportSummary } from '../types'

const pageSize = 10
const router = useRouter()
const route = useRoute()
const reports = ref<ReportSummary[]>([])
const categories = ref<Category[]>([])
const categoryFilter = ref('all')
const menu = ref<{ x: number; y: number; id: number | null; mode: 'actions' | 'name'; draft: string; action: 'add' | 'edit' } | null>(null)
const selected = ref<number[]>([])
const showMove = ref(false)
const showCreate = ref(false)
const keyword = ref('')
const kindFilter = ref<'all' | 'sheet' | 'board'>('all')
const createForm = ref({ name: '', kind: 'sheet', entryPath: '' })
const createError = ref('')
const moveTarget = ref('')
const moveError = ref('')
const moving = ref(false)
const expanded = ref<Record<number, boolean>>({})
const recycle = ref(false)
const error = ref('')
const loading = ref(false)
const listLoading = ref(false)
const page = ref(1)

const visible = computed(() => reports.value.filter((report) => {
  if (!recycle.value) {
    if (categoryFilter.value === 'none' && report.categoryId) return false
    if (categoryFilter.value !== 'all' && categoryFilter.value !== 'none' && String(report.categoryId) !== categoryFilter.value) return false
    if (kindFilter.value === 'board' && !reportIsBoard(report)) return false
    if (kindFilter.value === 'sheet' && reportIsBoard(report)) return false
  }
  const query = keyword.value.trim().toLowerCase()
  if (!query) return true
  return `${report.name} ${report.description ?? ''}`.toLowerCase().includes(query)
}))

const pageCount = computed(() => Math.max(1, Math.ceil(visible.value.length / pageSize)))
const pageRows = computed(() => {
  const start = (page.value - 1) * pageSize
  return visible.value.slice(start, start + pageSize)
})
const pageAllChecked = computed(() => pageRows.value.length > 0 && pageRows.value.every((report) => selected.value.includes(report.id)))

const folderRows = computed(() => {
  const byParent = new Map<number | null, Category[]>()
  for (const category of categories.value) {
    const key = category.parentId ?? null
    const list = byParent.get(key) ?? []
    list.push(category)
    byParent.set(key, list)
  }
  const rows: Array<Category & { depth: number; hasChildren: boolean }> = []
  const walk = (parentId: number | null, depth: number) => {
    for (const category of byParent.get(parentId) ?? []) {
      const children = byParent.get(category.id) ?? []
      rows.push({ ...category, depth, hasChildren: children.length > 0 })
      if (children.length && expanded.value[category.id] !== false) walk(category.id, depth + 1)
    }
  }
  walk(null, 0)
  return rows
})

const selectedFolder = computed(() => {
  if (categoryFilter.value === 'all' || categoryFilter.value === 'none') return null
  return categories.value.find((category) => String(category.id) === categoryFilter.value) ?? null
})

const listTitle = computed(() => {
  if (recycle.value) return '回收站'
  if (categoryFilter.value === 'none') return '未分类'
  return selectedFolder.value?.name || '全部报表'
})

function folderCount(id: number | 'all' | 'none') {
  if (recycle.value) return 0
  return reports.value.filter((report) => {
    if (id === 'all') return true
    if (id === 'none') return !report.categoryId
    return report.categoryId === id
  }).length
}

function rowMenu(report: ReportSummary): DropdownOption[] {
  if (recycle.value) {
    return [
      { label: '还原', key: 'restore' },
      { label: '彻底删除', key: 'purge' },
    ]
  }
  const options: DropdownOption[] = [
    { label: reportIsBoard(report) ? '编辑' : '设计', key: 'design' },
  ]
  if (!reportIsBoard(report)) options.push({ label: '预览', key: 'preview' })
  if (boardHref(report)) options.push({ label: '看板', key: 'board' })
  options.push({ label: '复制', key: 'copy' })
  return options
}

function onRowAction(report: ReportSummary, key: string) {
  if (key === 'design') void router.push(`/designer/${report.id}`)
  if (key === 'preview') void router.push(`/preview/${report.id}`)
  if (key === 'board') openReportBoard(report)
  if (key === 'copy') void duplicate(report.id)
  if (key === 'restore') void restore(report.id)
  if (key === 'purge') void purge(report.id)
}

function categoryLabel(id?: number | null) {
  return categories.value.find((item) => item.id === id)?.name || '未分类'
}

function reportIsBoard(report: ReportSummary) {
  return categoryLabel(report.categoryId) === '主计划报表' || isBoard(report)
}

function clampPage() {
  if (page.value > pageCount.value) page.value = pageCount.value
  if (page.value < 1) page.value = 1
}

async function load() {
  error.value = ''
  listLoading.value = true
  try {
    categories.value = await api.listCategories()
    reports.value = recycle.value ? await api.listRecycle() : await api.listReports()
    selected.value = []
    clampPage()
  } finally {
    listLoading.value = false
  }
}

function openReportBoard(report: ReportSummary) {
  const href = boardHref(report)
  if (!href) return
  const url = new URL(href, location.origin)
  url.searchParams.set('from', 'reports')
  const path = url.pathname + url.search + url.hash
  if (url.pathname.startsWith('/material-plan/')) {
    void router.push(path)
    return
  }
  window.location.href = path
}

function openCreate() {
  const folderIsBoard = selectedFolder.value?.name === '主计划报表'
  createForm.value = { name: '', kind: folderIsBoard ? 'board' : 'sheet', entryPath: '' }
  createError.value = ''
  showCreate.value = true
}

function closeCreate() {
  if (loading.value) return
  showCreate.value = false
}

async function create() {
  const kind = createForm.value.kind === 'board' ? 'board' : 'sheet'
  const entryPath = kind === 'board' ? createForm.value.entryPath.trim() : ''
  if (entryPath && !entryPath.startsWith('/')) {
    createError.value = '看板地址需要以 / 开头'
    return
  }
  loading.value = true
  createError.value = ''
  error.value = ''
  try {
    const categoryId = selectedFolder.value?.id ?? null
    const report = await api.createReport(createForm.value.name.trim() || '未命名报表', '', categoryId, kind, entryPath || null)
    showCreate.value = false
    await router.push(`/designer/${report.id}`)
  } catch (err) {
    createError.value = err instanceof Error ? err.message : '创建失败'
  } finally {
    loading.value = false
  }
}

async function duplicate(id: number) {
  error.value = ''
  try {
    const detail = await api.getReport(id)
    const copyName = `${detail.name} 副本`.slice(0, 128)
    const created = await api.createReport(
      copyName,
      detail.description ?? '',
      detail.categoryId ?? null,
      reportIsBoard(detail) ? 'board' : 'sheet',
      boardEntry(detail),
    )
    await api.updateReport(created.id, {
      name: copyName,
      description: detail.description,
      template: detail.template,
    })
    await api.copyReportDatasets(created.id, id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '复制失败'
  }
}

async function removeSelected() {
  if (!selected.value.length) return
  if (!window.confirm(`把所选 ${selected.value.length} 张报表移入回收站？`)) return
  error.value = ''
  try {
    for (const id of selected.value) await api.deleteReport(id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

async function restore(id: number) {
  error.value = ''
  try {
    await api.restoreReport(id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '还原失败'
  }
}

async function purge(id: number) {
  if (!window.confirm('彻底删除后不能恢复。继续？')) return
  error.value = ''
  try {
    await api.purgeReport(id)
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

function openMenu(event: MouseEvent, id: number | null) {
  selectFolder(id == null ? 'all' : String(id))
  menu.value = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 168)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 132)),
    id,
    mode: 'actions',
    draft: '',
    action: 'add',
  }
}

function closeMenu() {
  menu.value = null
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('.tree-menu')) return
  closeMenu()
}

function beginAdd() {
  if (!menu.value) return
  menu.value = { ...menu.value, mode: 'name', action: 'add', draft: '' }
}

function beginEdit() {
  if (!menu.value?.id) return
  const current = categories.value.find((category) => category.id === menu.value?.id)
  menu.value = { ...menu.value, mode: 'name', action: 'edit', draft: current?.name ?? '' }
}

async function submitMenu() {
  if (!menu.value) return
  const { id, action, draft } = menu.value
  const name = draft.trim()
  if (!name) return
  error.value = ''
  closeMenu()
  try {
    if (action === 'edit' && id != null) {
      await api.renameCategory(id, name)
    } else {
      await api.createCategory(name, id)
      if (id != null) expanded.value = { ...expanded.value, [id]: true }
    }
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : action === 'edit' ? '重命名失败' : '文件夹创建失败'
  }
}

async function removeFromMenu() {
  const id = menu.value?.id
  closeMenu()
  if (id != null) await removeCategory(id)
}

async function removeCategory(id: number) {
  if (!window.confirm('删除文件夹后，里面的报表会变为未分类，子文件夹会上移。继续？')) return
  error.value = ''
  try {
    await api.deleteCategory(id)
    if (categoryFilter.value === String(id)) categoryFilter.value = 'all'
    await load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除文件夹失败'
  }
}

function openMove() {
  if (!selected.value.length || moving.value) return
  closeMenu()
  moveTarget.value = ''
  moveError.value = ''
  showMove.value = true
}

function closeMove() {
  if (moving.value) return
  showMove.value = false
}

async function confirmMove() {
  if (!selected.value.length || moveTarget.value === '' || moving.value) return
  moveError.value = ''
  moving.value = true
  const categoryId = moveTarget.value === 'none' ? null : Number(moveTarget.value)
  try {
    await api.moveReports(selected.value, categoryId)
    categoryFilter.value = categoryId == null ? 'none' : String(categoryId)
    moveTarget.value = ''
    showMove.value = false
    await load()
  } catch (err) {
    moveError.value = err instanceof Error ? err.message : '移动失败'
  } finally {
    moving.value = false
  }
}

function toggle(id: number, checked: boolean) {
  selected.value = checked ? [...selected.value, id] : selected.value.filter((item) => item !== id)
}

function togglePage(checked: boolean) {
  const ids = pageRows.value.map((report) => report.id)
  selected.value = checked
    ? [...new Set([...selected.value, ...ids])]
    : selected.value.filter((id) => !ids.includes(id))
}

function selectFolder(id: string) {
  const leavingRecycle = recycle.value
  recycle.value = false
  categoryFilter.value = id
  page.value = 1
  if (leavingRecycle) {
    load().catch((err: Error) => {
      error.value = err.message
    })
  }
}

watch([keyword, kindFilter], () => {
  page.value = 1
})

function toggleExpand(id: number) {
  expanded.value = { ...expanded.value, [id]: expanded.value[id] === false }
}

function showRecycle(next: boolean) {
  recycle.value = next
  page.value = 1
  load().catch((err: Error) => {
    error.value = err.message
  })
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  load().catch((err: Error) => {
    error.value = err.message
  })
})

onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <PageSpin :show="listLoading" fill content-class="page">
    <Teleport defer to="#workspace-actions">
      <span class="spacer"></span>
      <n-input v-model:value="keyword" class="topbar-search" placeholder="搜索报表或说明" clearable />
      <n-button v-if="!recycle" type="primary" :disabled="loading" @click="openCreate">新建报表</n-button>
    </Teleport>

    <p v-if="error" class="banner">{{ error }}</p>
    <div class="browser">
      <aside class="folder-tree" @contextmenu.prevent>
        <div class="tree-label">文件夹</div>
        <ul class="tree">
          <li>
            <div class="tree-node" :class="{ active: !recycle && categoryFilter === 'all' }" @click="selectFolder('all')" @contextmenu.stop.prevent="openMenu($event, null)">
              <span class="tree-caret"></span>
              <span class="node-label">全部报表</span>
              <em v-if="!recycle" class="node-count">{{ folderCount('all') }}</em>
            </div>
          </li>
          <li v-for="folder in folderRows" :key="folder.id">
            <div class="tree-node" :class="{ active: !recycle && categoryFilter === String(folder.id) }" :style="{ paddingLeft: `${8 + folder.depth * 16}px` }" @click="selectFolder(String(folder.id))" @contextmenu.stop.prevent="openMenu($event, folder.id)">
              <button v-if="folder.hasChildren" type="button" class="tree-caret" :aria-label="expanded[folder.id] === false ? '展开' : '收起'" @click.stop="toggleExpand(folder.id)">{{ expanded[folder.id] === false ? '▸' : '▾' }}</button>
              <span v-else class="tree-caret"></span>
              <span class="node-label">{{ folder.name }}</span>
              <em v-if="!recycle" class="node-count">{{ folderCount(folder.id) }}</em>
            </div>
          </li>
          <li>
            <div class="tree-node" :class="{ active: !recycle && categoryFilter === 'none' }" @click="selectFolder('none')">
              <span class="tree-caret"></span>
              <span class="node-label">未分类</span>
              <em v-if="!recycle" class="node-count">{{ folderCount('none') }}</em>
            </div>
          </li>
        </ul>
        <ul class="tree">
          <li>
            <div class="tree-node" :class="{ active: route.path === '/reports/params' }" @click="router.push('/reports/params')">
              <span class="tree-caret"></span>
              <span class="node-label">参数配置</span>
            </div>
          </li>
        </ul>
        <div class="tree-split"></div>
        <ul class="tree">
          <li>
            <div class="tree-node" :class="{ active: recycle }" @click="showRecycle(true)">
              <span class="tree-caret"></span>
              <span class="node-label">回收站</span>
            </div>
          </li>
        </ul>
        <div v-if="menu" class="tree-menu" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }" @click.stop @contextmenu.prevent>
          <template v-if="menu.mode === 'actions'">
            <button type="button" @click="beginAdd"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v11M2.5 8h11" /></svg>添加下级</button>
            <button v-if="menu.id != null" type="button" @click="beginEdit"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.2 2.4l2.4 2.4L5.6 13H3.2v-2.4z" /></svg>编辑</button>
            <button v-if="menu.id != null" type="button" @click="removeFromMenu"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.4 4.5l.6 8.3h5.9l.6-8.3" /></svg>删除</button>
          </template>
          <form v-else class="tree-menu-form" @submit.prevent="submitMenu">
            <input v-model="menu.draft" :placeholder="menu.action === 'add' ? '下级文件夹名称' : '文件夹名称'" :aria-label="menu.action === 'add' ? '下级文件夹名称' : '文件夹名称'" />
            <button class="primary">确定</button>
          </form>
        </div>
      </aside>
      <main class="list-wrap">
        <div class="list-head">
          <div>
            <h1>{{ listTitle }}</h1>
            <p class="muted">{{ visible.length }} 张<span v-if="!recycle"> · 点名称进入设计</span></p>
          </div>
          <div v-if="!recycle" class="seg" role="tablist" aria-label="报表类型">
            <button type="button" :class="{ active: kindFilter === 'all' }" @click="kindFilter = 'all'">全部</button>
            <button type="button" :class="{ active: kindFilter === 'sheet' }" @click="kindFilter = 'sheet'">普通报表</button>
            <button type="button" :class="{ active: kindFilter === 'board' }" @click="kindFilter = 'board'">可视化看板</button>
          </div>
        </div>
        <section class="panel">
          <table class="table">
            <thead>
              <tr>
                <th v-if="!recycle" class="col-check"><input type="checkbox" :checked="pageAllChecked" aria-label="选择本页" @change="togglePage(($event.target as HTMLInputElement).checked)" /></th>
                <th>名称</th>
                <th class="col-kind">类型</th>
                <th class="col-time">{{ recycle ? '删除时间' : '更新' }}</th>
                <th class="col-more"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="pageRows.length === 0">
                <td :colspan="recycle ? 4 : 5" class="muted">{{ recycle ? '回收站是空的。' : '还没有报表。' }}</td>
              </tr>
              <tr v-for="report in pageRows" :key="report.id">
                <td v-if="!recycle"><input type="checkbox" :checked="selected.includes(report.id)" :aria-label="`选择${report.name}`" @change="toggle(report.id, ($event.target as HTMLInputElement).checked)" /></td>
                <td>
                  <button v-if="!recycle" type="button" class="name-link" @click="router.push(`/designer/${report.id}`)">{{ report.name }}</button>
                  <div v-else class="name-cell">{{ report.name }}</div>
                  <div class="muted">{{ report.description || '暂无说明' }}</div>
                </td>
                <td><span class="kind-tag" :class="{ board: reportIsBoard(report) }">{{ reportIsBoard(report) ? '看板' : '报表' }}</span></td>
                <td class="muted col-time">{{ (recycle ? report.deletedAt : report.updatedAt)?.slice(5, 16) }}</td>
                <td>
                  <n-dropdown trigger="click" :options="rowMenu(report)" @select="(key: string) => onRowAction(report, key)">
                    <button type="button" class="more" :aria-label="`${report.name}的操作`">···</button>
                  </n-dropdown>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="!recycle && selected.length" class="bulk">
            <span>已选 {{ selected.length }} 张</span>
            <button type="button" @click="openMove">移动</button>
            <button type="button" class="danger" @click="removeSelected">删除</button>
          </div>
          <div class="pager">
            <n-pagination v-model:page="page" :page-size="pageSize" :item-count="visible.length" :page-slot="5" />
          </div>
        </section>
      </main>
    </div>
    <n-modal v-model:show="showCreate" preset="card" title="新建报表" style="width: 420px" :mask-closable="!loading">
      <div class="form">
        <label>名称<n-input v-model:value="createForm.name" placeholder="未命名报表" /></label>
        <label>类型
          <n-select v-model:value="createForm.kind" :options="[{ label: '普通报表', value: 'sheet' }, { label: '可视化看板', value: 'board' }]" />
        </label>
        <label v-if="createForm.kind === 'board'">看板地址<n-input v-model:value="createForm.entryPath" placeholder="/operations/{id}" /></label>
        <p v-if="createError" class="banner">{{ createError }}</p>
      </div>
      <template #footer>
        <div class="inline move-actions">
          <n-button :disabled="loading" @click="closeCreate">取消</n-button>
          <n-button type="primary" :disabled="loading" @click="create">确定</n-button>
        </div>
      </template>
    </n-modal>
    <n-modal v-model:show="showMove" preset="card" title="移动到" style="width: 420px" :mask-closable="!moving">
      <p class="muted">已选 {{ selected.length }} 张报表</p>
      <div class="move-folders" role="listbox" aria-label="文件夹">
        <button type="button" class="tree-node" role="option" :aria-selected="moveTarget === 'none'" :class="{ active: moveTarget === 'none' }" @click="moveTarget = 'none'">
          <span class="node-label">未分类</span>
        </button>
        <button v-for="folder in folderRows" :key="folder.id" type="button" class="tree-node" role="option" :aria-selected="moveTarget === String(folder.id)" :class="{ active: moveTarget === String(folder.id) }" :style="{ paddingLeft: `${8 + folder.depth * 16}px` }" @click="moveTarget = String(folder.id)">
          <span class="node-label">{{ folder.name }}</span>
        </button>
      </div>
      <p v-if="moveError" class="banner">{{ moveError }}</p>
      <template #footer>
        <div class="inline move-actions">
          <n-button :disabled="moving" @click="closeMove">取消</n-button>
          <n-button type="primary" :disabled="moveTarget === '' || moving" @click="confirmMove">确定</n-button>
        </div>
      </template>
    </n-modal>
  </PageSpin>
</template>
