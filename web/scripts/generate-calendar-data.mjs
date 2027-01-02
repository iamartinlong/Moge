// 生成日历组件使用的节气、节日与法定节假日静态数据。
// 依赖 devDependency lunar-javascript@1.8.3（MIT）：
//   pnpm -C web calendar:generate
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { Solar, HolidayUtil } = require('lunar-javascript')
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(webRoot, 'src/settings/calendarData.ts')

const START_YEAR = 2024
const END_YEAR = 2035
const HOLIDAY_END_YEAR = 2027

const FESTIVAL_NAME_MAP = {
  元旦节: '元旦',
  国庆节: '国庆',
  元宵节: '元宵',
  端午节: '端午',
  七夕节: '七夕',
  中秋节: '中秋',
  重阳节: '重阳',
  腊八节: '腊八',
  龙头节: '龙抬头',
}

const KEEP_FESTIVALS = new Set([
  '元旦',
  '情人节',
  '妇女节',
  '植树节',
  '愚人节',
  '劳动节',
  '青年节',
  '母亲节',
  '儿童节',
  '父亲节',
  '建党节',
  '建军节',
  '教师节',
  '国庆',
  '平安夜',
  '圣诞节',
  '春节',
  '元宵',
  '端午',
  '七夕',
  '中秋',
  '重阳',
  '腊八',
  '除夕',
  '龙抬头',
])

const pad = (value) => String(value).padStart(2, '0')
const terms = {}
const festivals = {}

for (let year = START_YEAR; year <= END_YEAR; year++) {
  for (let month = 1; month <= 12; month++) {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
    for (let day = 1; day <= daysInMonth; day++) {
      const solar = Solar.fromYmd(year, month, day)
      const lunar = solar.getLunar()
      const key = `${year}-${pad(month)}-${pad(day)}`
      const term = lunar.getJieQi()
      if (term) terms[key] = term
      const names = [...lunar.getFestivals(), ...solar.getFestivals()]
        .map((name) => FESTIVAL_NAME_MAP[name] || name)
        .filter((name) => KEEP_FESTIVALS.has(name))
      if (names.length) festivals[key] = names[0]
    }
  }
}

const holidays = {}
for (let year = START_YEAR; year <= HOLIDAY_END_YEAR; year++) {
  for (const holiday of HolidayUtil.getHolidays(year)) {
    holidays[holiday.getDay()] = holiday.isWork() ? 'work' : 'off'
  }
}

const lines = []
lines.push('// 该文件由 scripts/generate-calendar-data.mjs 生成，请勿手改。')
lines.push(
  '// 数据来源：lunar-javascript@1.8.3（MIT）；节气/节日覆盖 2024–2035，法定节假日覆盖 2024–2027。'
)
lines.push('')
lines.push(`export const CALENDAR_DATA_START_YEAR = ${START_YEAR}`)
lines.push(`export const CALENDAR_DATA_END_YEAR = ${END_YEAR}`)
lines.push(`export const CALENDAR_HOLIDAY_END_YEAR = ${HOLIDAY_END_YEAR}`)
lines.push('')
lines.push('export const CALENDAR_TERM_DATA: Record<string, string> = {')
for (const key of Object.keys(terms).sort()) lines.push(`  '${key}': '${terms[key]}',`)
lines.push('}')
lines.push('')
lines.push('export const CALENDAR_FESTIVAL_DATA: Record<string, string> = {')
for (const key of Object.keys(festivals).sort()) lines.push(`  '${key}': '${festivals[key]}',`)
lines.push('}')
lines.push('')
lines.push("export const CALENDAR_HOLIDAY_DATA: Record<string, 'off' | 'work'> = {")
for (const key of Object.keys(holidays).sort()) lines.push(`  '${key}': '${holidays[key]}',`)
lines.push('}')
lines.push('')

writeFileSync(target, `${lines.join('\n')}\n`, 'utf8')
console.log(
  `已生成 ${target}：节气 ${Object.keys(terms).length} 条、节日 ${Object.keys(festivals).length} 条、节假日 ${Object.keys(holidays).length} 条`
)
