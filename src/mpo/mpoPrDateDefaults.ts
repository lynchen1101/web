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

export function mpoPrDefaultRange(refDate?: Date | string) {
  const now = refDate ? new Date(refDate) : new Date()
  const twoMonthsBackFirst = new Date(now.getFullYear(), now.getMonth() - 2, 1)
  return {
    start_date: toYmd(mondayOfWeekContaining(twoMonthsBackFirst)),
    end_date: toYmd(mondayOfWeekContaining(now)),
  }
}