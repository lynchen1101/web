// 临时演示入口，只记录进入状态，不参与业务接口鉴权。
const key = 'report-studio:demo'
export const displayName = '演示用户'

export function checkSession() {
  return sessionStorage.getItem(key) === '1' || Number(localStorage.getItem(key)) > Date.now()
}

export function login(remember = false) {
  if (remember) {
    localStorage.setItem(key, String(Date.now() + 7 * 86400000))
  } else {
    sessionStorage.setItem(key, '1')
  }
}

export function logout() {
  sessionStorage.removeItem(key)
  localStorage.removeItem(key)
}
