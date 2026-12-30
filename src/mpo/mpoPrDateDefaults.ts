function pad(n: number) {
  return String(n).padStart(2, '0')
}

function toYmd(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 日期 d 所在周的周一（周一为一周起点） */
function mondayOfWeekContaining(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = x.getDay()
  const diff = day === 0 ? -6 : 1 - day
  x.setDate(x.getDate() + diff)
  return x
}

/** 当月向前偏移 3 个月的 1 号 */
export function mpoDefaultStartDate(refDate?: Date | string) {
  const now = refDate ? new Date(refDate) : new Date()
  return toYmd(new Date(now.getFullYear(), now.getMonth() - 3, 1))
}

export function mpoPrDefaultRange(refDate?: Date | string) {
  const now = refDate ? new Date(refDate) : new Date()
  return {
    start_date: mpoDefaultStartDate(now),
    end_date: toYmd(mondayOfWeekContaining(now)),
  }
}

/** MRP 通用报表默认区间：开始为前 3 月 1 号；结束为当月最后一天（急单数量结束仍为本周一） */
export function mpoReportDefaultRange(refDate?: Date | string) {
  const now = refDate ? new Date(refDate) : new Date()
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return { start_date: mpoDefaultStartDate(now), end_date: toYmd(monthEnd) }
}

/** 叫料计划直接释放率：开始为当月 1 号，结束为当月最后一天 */
export function mpoCallDefaultRange(refDate?: Date | string) {
  const now = refDate ? new Date(refDate) : new Date()
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return {
    start_date: toYmd(new Date(now.getFullYear(), now.getMonth(), 1)),
    end_date: toYmd(monthEnd),
  }
}