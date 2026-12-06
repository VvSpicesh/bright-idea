import { describe, expect, it } from 'vitest'
import { castHexagram, type TurtleCastingHistoryEntry } from './casting'
import { buildNaJia, describeFlyingSpirit, findUseSpiritOptions, resolveUseSpirit } from './naJia'
import { castingCalendar, describeStrength } from './useSpiritCalendar'
import { isTurtleCastingHistoryEntry } from '../history/turtleHistory'
import { buildTurtleAiContext, buildTurtleReadingPrompt } from './turtleReading'

const values = [8, 8, 7, 7, 7, 7] as const
const chart = castHexagram(values)
const layout = buildNaJia(chart)
const date = { castAt: '2024-12-18T04:00:00Z', timeZone: 'Asia/Shanghai' }

describe('用神伏神和月日作用', () => {
  it('天山遁用子孙查到乾宫首卦初爻甲子，艮内卦丙辰飞来克伏', () => {
    expect(chart.original.number).toBe(33)
    const result = resolveUseSpirit('', layout, { kin: '子孙', position: '初爻' })
    expect(result.candidates).toHaveLength(1)
    expect(result.selected).toMatchObject({ position: '初爻', stemBranch: '甲子', element: '水', kin: '子孙' })
    expect(describeFlyingSpirit(result.selected!)).toBe('飞神 初爻 丙辰土 父母 · 飞神土克伏神水')
  })

  it('本卦已有父母时保留全部明爻，不另外查伏神', () => {
    const visible = findUseSpiritOptions(layout, '父母')
    expect(visible.map((line) => line.position)).toEqual(['初爻', '上爻'])
    expect(visible.every((line) => !line.flying)).toBe(true)
  })

  it('天风姤取妻财，飞神亥水生伏神寅木', () => {
    const gou = buildNaJia(castHexagram([8, 7, 7, 7, 7, 7]))
    const hidden = findUseSpiritOptions(gou, '妻财')
    expect(hidden.map(describeFlyingSpirit)).toEqual(['飞神 二爻 辛亥水 子孙 · 飞神水生伏神木'])
  })

  it('月日相反分别列出，地支相冲与五行关系可以并列', () => {
    const calendar = castingCalendar(date)!
    expect(calendar).toEqual({ month: '丙子', day: '丙辰' })
    const [hidden] = findUseSpiritOptions(layout, '子孙')
    expect(describeStrength(calendar, hidden)).toEqual([
      '月建 丙子（子水） · 月建水与伏神水同类',
      '日辰 丙辰（辰土） · 日辰土克伏神水',
    ])
    expect(describeStrength({ month: '庚午', day: '甲辰' }, hidden)[0]).toContain('伏神水克月建火；午与子相冲')
  })

  it('立春以同一节气瞬间交月，日辰按记录时区午夜换日', () => {
    expect(castingCalendar({ castAt: '2024-02-04T08:25:00Z', timeZone: 'Asia/Shanghai' })?.month).toBe('乙丑')
    expect(castingCalendar({ castAt: '2024-02-04T08:28:00Z', timeZone: 'America/Los_Angeles' })?.month).toBe('丙寅')
    expect(castingCalendar({ castAt: '2024-02-09T15:30:00Z', timeZone: 'Asia/Shanghai' })?.day).toBe('癸卯')
    expect(castingCalendar({ castAt: '2024-02-09T16:00:00Z', timeZone: 'Asia/Shanghai' })?.day).toBe('甲辰')
    expect(castingCalendar({ castAt: '2024-02-09T16:00:00Z', timeZone: 'America/Los_Angeles' })?.day).toBe('癸卯')
  })

  it('时间不可靠的历史可还原伏神和选择，提示词明确缺少旺衰依据', () => {
    const record: TurtleCastingHistoryEntry = {
      version: 1, kind: 'turtle-casting', id: 'legacy', savedAt: date.castAt, question: '',
      chart, input: { mode: 'values', values }, useSpirit: { kin: '子孙', position: '初爻' },
    }
    expect(isTurtleCastingHistoryEntry(record)).toBe(true)
    expect(castingCalendar(record)).toBeUndefined()
    expect(castingCalendar({ ...date, castAt: '2024-12-18T04:00' })).toBeUndefined()
    expect(castingCalendar({ ...date, timeZone: 'unknown' })).toBeUndefined()
    const prompt = buildTurtleReadingPrompt(record)
    expect(prompt).toContain('已确认用神爻：初爻 甲子水 子孙（伏神）')
    expect(prompt).toContain('缺少起卦时间，无法计算旺衰')
    expect(prompt).toContain('飞神土克伏神水')
    const ai = buildTurtleAiContext(record, '通用')
    expect(ai).not.toMatch(/月建|日辰|旺衰/)
    expect(ai).toContain('飞神土克伏神水')
    const datedAi = buildTurtleAiContext({ ...record, ...date }, '通用')
    expect(datedAi).toMatch(/月建 [^\n]+ · /)
    expect(datedAi).toMatch(/日辰 [^\n]+ · /)
  })
})
