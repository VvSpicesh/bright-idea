import { describe, expect, it } from 'vitest'
import { castHexagram, castRapidHexagram, coinMappings, coinsToLine, defaultCoinMapping, type LineValue } from './casting'

// Trigram pairs in received Zhouyi order, upper first.
const pairs = '乾乾 坤坤 坎震 艮坎 坎乾 乾坎 坤坎 坎坤 巽乾 乾兑 坤乾 乾坤 乾离 离乾 坤艮 震坤 兑震 艮巽 坤兑 巽坤 离震 艮离 艮坤 坤震 乾震 艮乾 艮震 兑巽 坎坎 离离 兑艮 震巽 乾艮 震乾 离坤 坤离 巽离 离兑 坎艮 震坎 艮兑 巽震 兑乾 乾巽 兑坤 坤巽 兑坎 坎巽 兑离 离巽 震震 艮艮 巽艮 震兑 震离 离艮 巽巽 兑兑 巽坎 坎兑 巽兑 震艮 坎离 离坎'.split(' ')
const lines = {
  乾: [7, 7, 7], 坤: [8, 8, 8], 震: [7, 8, 8], 艮: [8, 8, 7],
  离: [7, 8, 7], 坎: [8, 7, 8], 兑: [7, 7, 8], 巽: [8, 7, 7],
} as const
const names = '乾 坤 屯 蒙 需 讼 师 比 小畜 履 泰 否 同人 大有 谦 豫 随 蛊 临 观 噬嗑 贲 剥 复 无妄 大畜 颐 大过 坎 离 咸 恒 遁 大壮 晋 明夷 家人 睽 蹇 解 损 益 夬 姤 萃 升 困 井 革 鼎 震 艮 渐 归妹 丰 旅 巽 兑 涣 节 中孚 小过 既济 未济'.split(' ')

describe('龟壳摇卦', () => {
  it.each(pairs.map((pair, index) => [index + 1, names[index], pair] as const))('识别第 %i 卦 %s', (number, name, pair) => {
    const [upper, lower] = [...pair] as (keyof typeof lines)[]
    const chart = castHexagram([...lines[lower], ...lines[upper]])
    expect(chart.original).toEqual({ number, name, upper, lower })
    expect(chart.changed).toBeNull()
  })

  it('按初爻至上爻记录四种爻值并只反转动爻', () => {
    const chart = castHexagram([6, 7, 8, 7, 8, 9])
    expect(chart.lines.map(({ yang, moving, changedYang }) => [yang, moving, changedYang])).toEqual([
      [false, true, true], [true, false, true], [false, false, false],
      [true, false, true], [false, false, false], [true, true, false],
    ])
    expect(chart.movingLines).toEqual(['初爻', '上爻'])
    expect(chart.original).toMatchObject({ name: '未济', upper: '离', lower: '坎' })
    expect(chart.changed).toMatchObject({ name: '归妹', upper: '震', lower: '兑' })
  })

  it.each([0, 1, 2, 3, 4, 5, 6])('处理 %i 个动爻', (count) => {
    const values = Array.from({ length: 6 }, (_, index): LineValue => index < count ? 6 : 8)
    const chart = castHexagram(values)
    expect(chart.original.name).toBe('坤')
    expect(chart.movingLines).toHaveLength(count)
    expect(chart.changed?.name ?? null).toBe([null, '复', '临', '泰', '大壮', '夬', '乾'][count])
  })

  it('全老阳变为全阴', () => {
    expect(castHexagram([9, 9, 9, 9, 9, 9]).changed?.name).toBe('坤')
  })

  it.each([
    [['front', 'front', 'front'], 6],
    [['front', 'front', 'back'], 7],
    [['front', 'back', 'back'], 8],
    [['back', 'back', 'back'], 9],
  ] as const)('按默认映射将 %j 计为 %i', (faces, expected) => {
    expect(coinsToLine(faces, coinMappings[defaultCoinMapping])).toBe(expected)
  })

  it('两种计分规则均覆盖四种爻值', () => {
    const tosses = [
      ['back', 'back', 'back'], ['front', 'back', 'back'],
      ['front', 'front', 'back'], ['front', 'front', 'front'],
    ] as const
    expect(tosses.map((toss) => coinsToLine(toss, coinMappings.frontThree))).toEqual([6, 7, 8, 9])
    expect(tosses.map((toss) => coinsToLine(toss, coinMappings.frontTwo))).toEqual([9, 8, 7, 6])
  })
})


it('六枚法和 7/8 直录识别相同本卦，但动爻语义不同', () => {
  const rapid = castRapidHexagram(['back', 'front', 'front', 'front', 'front', 'front'])
  const manual = castHexagram([7, 8, 8, 8, 8, 8])
  expect(rapid.original).toEqual(manual.original)
  expect(rapid.original).toEqual({ number: 24, name: '复', upper: '坤', lower: '震' })
  expect(rapid.lines.map((line) => line.yang)).toEqual([true, false, false, false, false, false])
  expect(rapid.moving).toBe('not-applicable')
  expect(rapid.lines[0]).not.toHaveProperty('value')
  expect(manual.movingLines).toEqual([])
})
