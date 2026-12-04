import { expect, it } from 'vitest'
import { castHexagram, castRapidHexagram, hexagramCatalog } from './casting'
import { buildNaJia, suggestUseSpirit, findVisibleSpiritCandidates } from './naJia'

it('八宫章的六十四卦均归入对应宫，各世次的世应相隔三爻', () => {
  const palaces = {
    乾: [1, 44, 33, 12, 20, 23, 35, 14],
    坎: [29, 60, 3, 63, 49, 55, 36, 7],
    艮: [52, 22, 26, 41, 38, 10, 61, 53],
    震: [51, 16, 40, 32, 46, 48, 28, 17],
    巽: [57, 9, 37, 42, 25, 21, 27, 18],
    离: [30, 56, 50, 64, 4, 59, 6, 13],
    坤: [2, 24, 19, 11, 34, 43, 5, 8],
    兑: [58, 47, 45, 31, 39, 15, 62, 54],
  }
  for (const [palace, numbers] of Object.entries(palaces)) {
    numbers.forEach((number, index) => {
      const { upper, lower } = hexagramCatalog.find((entry) => entry.number === number)!
      const layout = buildNaJia(castHexagram([...lower.lines, ...upper.lines].map((yang) => yang ? 7 : 8)))
      const shi = [6, 1, 2, 3, 4, 5, 4, 3][index]
      const ying = [3, 4, 5, 6, 1, 2, 1, 6][index]
      expect(layout.palace).toMatchObject({ name: palace, shi })
      expect(layout.ying).toBe(ying)
      expect(layout.lines[shi - 1].role).toBe('世')
      expect(layout.lines[ying - 1].role).toBe('应')
    })
  }
})

it('六亲歌及乾变小畜原例：乾宫金，四爻官鬼化父母', () => {
  const layout = buildNaJia(castHexagram([7, 7, 7, 9, 7, 7]))
  expect(layout.palace).toMatchObject({ name: '乾', element: '金' })
  expect(layout.lines.map(({ stemBranch, element, kin, role }) => [stemBranch, element, kin, role])).toEqual([
    ['甲子', '水', '子孙', undefined], ['甲寅', '木', '妻财', undefined], ['甲辰', '土', '父母', '应'],
    ['壬午', '火', '官鬼', undefined], ['壬申', '金', '兄弟', undefined], ['壬戌', '土', '父母', '世'],
  ])
  expect(layout.lines.filter(({ transformed }) => transformed).map(({ transformed }) => transformed))
    .toEqual([{ stemBranch: '辛未', element: '土', kin: '父母' }])
  expect(suggestUseSpirit('合同会按时签吗')?.kin).toBe('父母')
  expect(findVisibleSpiritCandidates(layout, '父母').map(({ position }) => position)).toEqual(['三爻', '上爻'])
})

it('动变章水天需变天水讼：四条化爻皆按坤宫土定六亲', () => {
  const chart = castHexagram([9, 7, 9, 6, 7, 6])
  expect([chart.original.number, chart.changed?.number]).toEqual([5, 6])
  const layout = buildNaJia(chart)
  expect(layout.palace).toEqual({ name: '坤', element: '土', stage: '游魂', shi: 4 })
  expect(layout.lines.flatMap(({ position, transformed }) => transformed ? [[position, transformed.stemBranch, transformed.kin]] : [])).toEqual([
    ['初爻', '戊寅', '官鬼'], ['三爻', '戊午', '父母'], ['四爻', '壬午', '父母'], ['上爻', '壬戌', '兄弟'],
  ])
})

it('六枚速起地雷复装本卦纳甲，动静不适用，缺父母爻', () => {
  const layout = buildNaJia(castRapidHexagram(['back', 'front', 'front', 'front', 'front', 'front']))
  expect(layout.palace).toEqual({ name: '坤', element: '土', stage: '一世', shi: 1 })
  expect(layout.lines.map(({ stemBranch }) => stemBranch)).toEqual(['庚子', '庚寅', '庚辰', '癸丑', '癸亥', '癸酉'])
  expect(layout.lines.every(({ moving, transformed }) => moving === undefined && transformed === undefined)).toBe(true)
  expect(findVisibleSpiritCandidates(layout, '父母')).toEqual([])
  expect(suggestUseSpirit('接下来如何')).toBeUndefined()
  expect(suggestUseSpirit('合同和回款怎么样')).toBeUndefined()
})
