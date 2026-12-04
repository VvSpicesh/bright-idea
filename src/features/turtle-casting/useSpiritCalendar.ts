import { Solar } from 'lunar-typescript'
import type { TurtleCastingRecord } from './casting'
import { branchElements, describeElementRelation, type UseSpiritCandidate } from './naJia'

const clashes = ['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥']
export const missingCastingTime = '缺少起卦时间，无法计算旺衰'

function solarInZone(date: Date, timeZone: string) {
  const fields = new Intl.DateTimeFormat('en-GB', {
    calendar: 'gregory', numberingSystem: 'latn', timeZone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(date)
  const parts = Object.fromEntries(fields.map(({ type, value }) => [type, Number(value)]))
  return Solar.fromYmdHms(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second)
}

export function castingCalendar({ castAt, timeZone }: Pick<TurtleCastingRecord, 'castAt' | 'timeZone'>) {
  // A zone-free wall time in an old record cannot identify the instant of a solar term.
  if (!castAt || !timeZone || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(castAt)) return undefined
  const date = new Date(castAt)
  if (!Number.isFinite(date.getTime())) return undefined
  try {
    // The library's solar-term timetable uses China Standard Time. The day,
    // like the existing lunar-date conversion, follows the local civil date.
    const month = solarInZone(date, 'Etc/GMT-8').getLunar().getMonthInGanZhiExact()
    const day = solarInZone(date, timeZone).getLunar().getDayInGanZhi()
    return { month, day }
  } catch {
    return undefined
  }
}

export function describeStrength(calendar: NonNullable<ReturnType<typeof castingCalendar>>, line: UseSpiritCandidate) {
  const target = line.stemBranch[1]
  return ([['月建', calendar.month], ['日辰', calendar.day]] as const).map(([label, ganZhi]) => {
    const branch = ganZhi[1]
    const element = branchElements[branch]
    const relation = describeElementRelation({ label, element }, { label: line.flying ? '伏神' : '用神爻', element: line.element })
    const clash = clashes.some((pair) => pair.includes(branch) && pair.includes(target) && branch !== target)
    return `${label} ${ganZhi}（${branch}${element}） · ${relation}${clash ? `；${branch}与${target}相冲` : ''}`
  })
}
