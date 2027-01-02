import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import {
  CALENDAR_FESTIVAL_DATA,
  CALENDAR_HOLIDAY_DATA,
  CALENDAR_TERM_DATA,
} from '@/settings/calendarData'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六']
const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

type CalendarData = {
  year: number
  month: number
  weekStart: 'sunday' | 'monday'
  locale: 'zh' | 'en'
  highlight: Set<number>
  range: Set<number>
  marks: Map<number, string>
  showTerms: boolean
  showFestivals: boolean
  showHolidays: boolean
  showAdjacent: boolean
  legend: boolean
  title: string
  note: string
}

function parseDayList(value: string, daysInMonth: number): number[] {
  const days: number[] = []
  for (const token of value.split(/[,，\s]+/)) {
    const part = token.trim()
    if (!part) continue
    const range = /^(\d{1,2})\s*[-~～至]\s*(\d{1,2})$/.exec(part)
    if (range) {
      const start = Number(range[1])
      const end = Number(range[2])
      if (start < 1 || end > daysInMonth || start > end) continue
      for (let day = start; day <= end; day++) days.push(day)
      continue
    }
    const day = Number(part)
    if (Number.isInteger(day) && day >= 1 && day <= daysInMonth) days.push(day)
  }
  return days
}

function parseDateSet(value: string, daysInMonth: number): Set<number> {
  return new Set(parseDayList(value, daysInMonth))
}

function parseBoolean(value: string): boolean {
  return !/^(false|off|no|0|none|无|关闭)$/i.test(value.trim())
}

function parseCalendar(text: string): CalendarData | null {
  let monthValue = ''
  let weekStart: 'sunday' | 'monday' = 'sunday'
  let locale: 'zh' | 'en' = 'zh'
  let title = ''
  let note = ''
  let highlightText = ''
  let rangeText = ''
  let showTerms = false
  let showFestivals = false
  let showHolidays = false
  let showAdjacent = true
  let legend = false
  const markLines: Array<[string, string]> = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const boolMatch =
      /^(show_terms|terms|show_festivals|festivals|show_holidays|holidays|show_adjacent|show_next|legend)(?:\s*[:：]\s*(.*))?$/i.exec(
        line
      )
    if (boolMatch) {
      const key = boolMatch[1].toLowerCase()
      const value = boolMatch[2] ?? ''
      const enabled = value === '' ? true : parseBoolean(value)
      if (key === 'show_terms' || key === 'terms') showTerms = enabled
      else if (key === 'show_festivals' || key === 'festivals') showFestivals = enabled
      else if (key === 'show_holidays' || key === 'holidays') showHolidays = enabled
      else if (key === 'show_adjacent' || key === 'show_next') showAdjacent = enabled
      else if (key === 'legend') legend = enabled
      continue
    }
    const match =
      /^(month|week_start|locale|title|note|highlight|range|mark|label)\s*[:：]\s*(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()
    if (key === 'month') monthValue = value
    else if (key === 'week_start') weekStart = /mon|一/i.test(value) ? 'monday' : 'sunday'
    else if (key === 'locale') locale = /en|英/i.test(value) ? 'en' : 'zh'
    else if (key === 'title') title = value
    else if (key === 'note') note = value
    else if (key === 'highlight') highlightText = value
    else if (key === 'range') rangeText = value
    else if (key === 'mark' || key === 'label') markLines.push([key, value])
  }
  const monthMatch = /^(\d{4})[-/.](\d{1,2})$/.exec(monthValue)
  if (!monthMatch) return null
  const year = Number(monthMatch[1])
  const month = Number(monthMatch[2])
  if (year < 1900 || year > 2999 || month < 1 || month > 12) return null
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const marks = new Map<number, string>()
  for (const [, value] of markLines) {
    const parts = value.split(/\s*[|｜]\s*/)
    const datePart = parts.shift() || ''
    const label = parts.join(' / ').trim()
    if (!datePart || !label) continue
    for (const day of parseDayList(datePart, daysInMonth)) {
      const existing = marks.get(day)
      marks.set(day, existing ? `${existing} / ${label}` : label)
    }
  }
  return {
    year,
    month,
    weekStart,
    locale,
    highlight: parseDateSet(highlightText, daysInMonth),
    range: parseDateSet(rangeText, daysInMonth),
    marks,
    showTerms,
    showFestivals,
    showHolidays,
    showAdjacent,
    legend,
    title,
    note,
  }
}

type CalendarCell = {
  day: number
  inMonth: boolean
  highlight: boolean
  range: boolean
}

export function buildCalendarCells(data: CalendarData): CalendarCell[] {
  const firstWeekday = new Date(Date.UTC(data.year, data.month - 1, 1)).getUTCDay()
  const offset = data.weekStart === 'monday' ? (firstWeekday + 6) % 7 : firstWeekday
  const daysInMonth = new Date(Date.UTC(data.year, data.month, 0)).getUTCDate()
  const prevMonthDays = new Date(Date.UTC(data.year, data.month - 1, 0)).getUTCDate()
  const cells: CalendarCell[] = []
  for (let index = 0; index < 42; index++) {
    const relative = index - offset
    if (relative < 0) {
      cells.push({
        day: prevMonthDays + relative + 1,
        inMonth: false,
        highlight: false,
        range: false,
      })
    } else if (relative >= daysInMonth) {
      cells.push({
        day: relative - daysInMonth + 1,
        inMonth: false,
        highlight: false,
        range: false,
      })
    } else {
      const day = relative + 1
      cells.push({
        day,
        inMonth: true,
        highlight: data.highlight.has(day),
        range: data.range.has(day),
      })
    }
  }
  return cells
}

export const Calendar01Config: FenceComponent = {
  fence: true,
  key: 'Calendar01',
  title: '日历',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['日历', 'calendar', '日期', '排期', '月历', '打卡'],
  insert:
    '```Calendar01\nmonth: 2027-01\nweek_start: sunday\nlocale: zh\nhighlight: 1\nrange: 10-12\nshow_terms: true\nshow_festivals: true\nshow_holidays: true\nmark: 15 | 发薪日\nnote: 高亮日期与标记可在组件中修改\n```',
  styles: {
    wrap: {
      margin: '20px auto',
      'max-width': '360px',
      padding: '14px',
      'border-radius': '12px',
      'background-color': '#ffffff',
      border: '1px solid #e5ece9',
      'box-sizing': 'border-box',
    },
    heading: {
      margin: '0 0 10px',
      'font-size': '14px',
      'font-weight': '700',
      'line-height': '1.6',
      'text-align': 'center',
      color: '#1f2d29',
    },
    weekdays: {
      display: 'flex',
      'flex-wrap': 'wrap',
      width: '100%',
    },
    weekday: {
      flex: '0 0 14.2857%',
      'max-width': '14.2857%',
      'box-sizing': 'border-box',
      'text-align': 'center',
      'font-size': '11px',
      'line-height': '2',
      color: '#7c8a86',
      'font-weight': '600',
    },
    grid: {
      display: 'flex',
      'flex-wrap': 'wrap',
      width: '100%',
    },
    cell: {
      flex: '0 0 14.2857%',
      'max-width': '14.2857%',
      'box-sizing': 'border-box',
      padding: '3px 0',
      'text-align': 'center',
    },
    day: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      width: '28px',
      height: '28px',
      margin: '0 auto',
      'border-radius': '50%',
      'font-size': '13px',
      'line-height': '1',
      'box-sizing': 'border-box',
      color: '#35433f',
    },
    adjacent: {
      color: '#b8c4c0',
    },
    range: {
      'background-color': '#f2f7f5',
      color: 'var(--md-primary-color)',
      'font-weight': '700',
    },
    highlight: {
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
      'font-weight': '700',
    },
    meta: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      'min-height': '12px',
      'margin-top': '1px',
      'line-height': '1',
      'white-space': 'nowrap',
    },
    markLabel: {
      'font-size': '9px',
      'line-height': '1',
      color: '#7c8a86',
    },
    holidayOff: {
      display: 'inline-block',
      'margin-left': '2px',
      padding: '1px 3px',
      'border-radius': '3px',
      'font-size': '9px',
      'line-height': '1',
      'background-color': '#fdf0ec',
      color: '#c2410c',
    },
    holidayWork: {
      display: 'inline-block',
      'margin-left': '2px',
      padding: '1px 3px',
      'border-radius': '3px',
      'font-size': '9px',
      'line-height': '1',
      'background-color': '#f1f5f4',
      color: '#5f746e',
    },
    legend: {
      margin: '10px 0 0',
      padding: '8px 0 0',
      'border-top': '1px solid #eef3f1',
      'font-size': '11px',
      'line-height': '1.8',
      color: '#7c8a86',
      'text-align': 'left',
    },
    note: {
      margin: '10px 0 0',
      padding: '8px 0 0',
      'border-top': '1px solid #eef3f1',
      'font-size': '11px',
      'line-height': '1.7',
      color: '#7c8a86',
      'text-align': 'center',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const data = parseCalendar(text)
    if (!data) {
      return `<section data-name="${key}" style="${style('wrap')}">日历：请填写 month: YYYY-MM（例如 2027-01）</section>`
    }
    const weekdays = data.locale === 'en' ? WEEKDAYS_EN : WEEKDAYS_ZH
    const title =
      data.title ||
      (data.locale === 'en'
        ? `${MONTHS_EN[data.month - 1]} ${data.year}`
        : `${data.year}年${data.month}月`)
    const weekStartOffset = data.weekStart === 'monday' ? 1 : 0
    const weekdayCells = weekdays
      .slice(weekStartOffset)
      .concat(weekdays.slice(0, weekStartOffset))
      .map((label) => `<span style="${style('weekday')}">${label}</span>`)
      .join('')
    const hasMarks =
      data.showTerms || data.showFestivals || data.showHolidays || data.marks.size > 0
    const cellStyle = hasMarks ? `${style('cell')};min-height:52px;` : style('cell')
    const termEntries: Array<{ day: number; label: string }> = []
    const festivalEntries: Array<{ day: number; label: string }> = []
    const markEntries: Array<{ day: number; label: string }> = []
    const pad = (value: number) => String(value).padStart(2, '0')
    const cells = buildCalendarCells(data)
      .map((cell) => {
        if (!cell.inMonth && !data.showAdjacent) {
          return `<section style="${cellStyle}"></section>`
        }
        const dayStyle = `${style('day')};${cell.highlight ? style('highlight') : cell.range ? style('range') : ''};${!cell.inMonth ? style('adjacent') : ''}`
        if (!cell.inMonth) {
          return `<section style="${cellStyle}"><span style="${dayStyle}">${cell.day}</span></section>`
        }
        const dateKey = `${data.year}-${pad(data.month)}-${pad(cell.day)}`
        const festival = data.showFestivals ? CALENDAR_FESTIVAL_DATA[dateKey] || '' : ''
        const term = data.showTerms ? CALENDAR_TERM_DATA[dateKey] || '' : ''
        const custom = data.marks.get(cell.day) || ''
        // 用户显式填写的 mark 优先于自动节气/节日标签，避免自定义标记被自动标签遮挡
        const label = custom || festival || term
        const holiday = data.showHolidays ? CALENDAR_HOLIDAY_DATA[dateKey] : undefined
        if (festival) festivalEntries.push({ day: cell.day, label: festival })
        if (term) termEntries.push({ day: cell.day, label: term })
        if (custom) markEntries.push({ day: cell.day, label: custom })
        const metaParts: string[] = []
        if (label) {
          metaParts.push(`<span style="${style('markLabel')}">${escapeHtml(label)}</span>`)
        }
        if (holiday) {
          metaParts.push(
            `<span style="${holiday === 'off' ? style('holidayOff') : style('holidayWork')}">${holiday === 'off' ? '休' : '班'}</span>`
          )
        }
        const meta =
          metaParts.length > 0 ? `<div style="${style('meta')}">${metaParts.join('')}</div>` : ''
        return `<section style="${cellStyle}"><span style="${dayStyle}">${cell.day}</span>${meta}</section>`
      })
      .join('')
    let legendHtml = ''
    if (data.legend) {
      const legendLines: string[] = []
      if (termEntries.length) {
        legendLines.push(
          `节气：${termEntries.map((item) => `${item.day}日 ${item.label}`).join('、')}`
        )
      }
      if (festivalEntries.length) {
        legendLines.push(
          `节日：${festivalEntries.map((item) => `${item.day}日 ${item.label}`).join('、')}`
        )
      }
      if (markEntries.length) {
        legendLines.push(
          `标记：${markEntries.map((item) => `${item.day}日 ${item.label}`).join('、')}`
        )
      }
      if (legendLines.length) {
        legendHtml = `<p style="${style('legend')}">${legendLines
          .map((line) => escapeHtml(line))
          .join('<br>')}</p>`
      }
    }
    const note = data.note ? `<p style="${style('note')}">${escapeHtml(data.note)}</p>` : ''
    return `<section data-name="${key}" role="group" aria-label="${escapeHtml(title)} 日历" style="${style('wrap')}"><div style="${style('heading')}">${escapeHtml(title)}</div><div style="${style('weekdays')}">${weekdayCells}</div><div style="${style('grid')}">${cells}</div>${legendHtml}${note}</section>`
  },
}
