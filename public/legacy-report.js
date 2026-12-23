// 兼容已有书签与后端保存的旧看板地址，页面由 Vue Router 渲染。
(() => {
  const query = new URLSearchParams(location.search)
  const file = location.pathname.split('/').pop()
  query.delete('embed')
  query.delete('workspace')
  let path = '/process'
  if (file === 'yunying-visual.html') {
    const id = query.get('id') || '15'
    path = /^\d+$/.test(id) ? `/operations/${id}` : '/reports'
    query.delete('id')
  } else {
    const tab = file === 'index.html' || !file ? query.get('tab') : file
    if (tab) query.set('tab', tab.replace(/\.html$/, ''))
  }
  location.replace(path + (query.size ? `?${query}` : '') + location.hash)
})()
