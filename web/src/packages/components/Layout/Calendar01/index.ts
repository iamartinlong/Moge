import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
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
  showAdjacent: boolean
  title: string
  note: string
}

function parseDateSet(value: string, daysInMonth: number): Set<number> {
  const set = new Set<number>()
  for (const token of value.split(/[,，\s]+/)) {
    const part = token.trim()
    if (!part) continue
    const range = /^(\d{1,2})\s*[-~～至]\s*(\d{1,2})$/.exec(part)
    if (range) {
      const start = Number(range[1])
      const end = Number(range[2])
      if (start < 1 || end > daysInMonth || start > end) continue
      for (let day = start; day <= end; day++) set.add(day)
      continue
    }
    const day = Number(part)
    if (Number.isInteger(day) && day >= 1 && day <= daysInMonth) set.add(day)
  }
  return set
}

function parseCalendar(text: string): CalendarData | null {
  let monthValue = ''
  let weekStart: 'sunday' | 'monday' = 'sunday'
  let locale: 'zh' | 'en' = 'zh'
  let title = ''
  let note = ''
  let highlightText = ''
  let rangeText = ''
  let showAdjacent = true
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const match =
      /^(month|week_start|locale|title|note|highlight|range|show_adjacent|show_next)\s*[:：]\s*(.*)$/i.exec(
        line
      )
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
    else if (key === 'show_adjacent' || key === 'show_next') {
      showAdjacent = !/^(false|off|no|0|none|无|关闭)$/i.test(value)
    }
  }
  const monthMatch = /^(\d{4})[-/.](\d{1,2})$/.exec(monthValue)
  if (!monthMatch) return null
  const year = Number(monthMatch[1])
  const month = Number(monthMatch[2])
  if (year < 1900 || year > 2999 || month < 1 || month > 12) return null
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return {
    year,
    month,
    weekStart,
    locale,
    highlight: parseDateSet(highlightText, daysInMonth),
    range: parseDateSet(rangeText, daysInMonth),
    showAdjacent,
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
    '```Calendar01\nmonth: 2027-01\nweek_start: sunday\nlocale: zh\nhighlight: 1\nrange: 10-12\nnote: 高亮日期可在组件中修改\n```',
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
    const cells = buildCalendarCells(data)
      .map((cell) => {
        if (!cell.inMonth && !data.showAdjacent) {
          return `<section style="${style('cell')}"></section>`
        }
        const dayStyle = `${style('day')};${cell.highlight ? style('highlight') : cell.range ? style('range') : ''};${!cell.inMonth ? style('adjacent') : ''}`
        return `<section style="${style('cell')}"><span style="${dayStyle}">${cell.day}</span></section>`
      })
      .join('')
    const note = data.note ? `<p style="${style('note')}">${escapeHtml(data.note)}</p>` : ''
    return `<section data-name="${key}" role="group" aria-label="${escapeHtml(title)} 日历" style="${style('wrap')}"><div style="${style('heading')}">${escapeHtml(title)}</div><div style="${style('weekdays')}">${weekdayCells}</div><div style="${style('grid')}">${cells}</div>${note}</section>`
  },
}
