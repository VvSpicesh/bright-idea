import { expect, it } from 'vitest'
import { hexagramCatalog, positions } from './casting'
import { hexagramText, movingLineText } from './turtleReading'
import book from './zhouyi.json'
import readingNotes from './zhouyiReadingNotes.json'

it('六十四卦经文与白话齐全，爻题逐位匹配排盘阴阳', () => {
  expect(book).toHaveLength(64)
  expect(book.flatMap((entry) => entry.lines)).toHaveLength(384)
  const texts = book.flatMap((entry) => [entry.judgment, ...entry.lines, ...(entry.extra ? [entry.extra] : [])])
  expect(texts).toHaveLength(450)
  for (const text of texts) {
    expect(text.original.trim()).not.toBe('')
    expect(text.plain.trim()).not.toBe('')
  }
  expect(new Set(texts.map((text) => text.plain)).size).toBe(450)
  for (const { number, lower, upper } of hexagramCatalog) {
    const item = hexagramText(number)!
    expect(item.number).toBe(number)
    expect(item.lines).toHaveLength(6)
    expect(item.source).toMatch(/^https:\/\/ctext\.org\/book-of-changes\//)
    const yinYang = [...lower.lines, ...upper.lines]
    positions.forEach((position, index) => {
      const value = yinYang[index] ? '九' : '六'
      const place = position[0]
      const label = index === 0 || index === 5 ? place + value : value + place
      expect(movingLineText(number, position)?.label).toBe(label)
    })
  }
  expect(book.filter((entry) => entry.extra).map((entry) => [entry.number, entry.extra!.label])).toEqual([[1, '用九'], [2, '用六']])
  expect(hexagramText(1)?.extra?.original).toBe('見群龍无首，吉。')
  expect(hexagramText(2)?.extra?.original).toBe('利永貞。')
})

it('64 卦与 384 爻有深化解读，逐句原文与底本逐字一致', () => {
  expect(readingNotes).toHaveLength(64)
  expect(readingNotes.flatMap((entry) => entry.lines)).toHaveLength(384)
  let count = 0
  const checks = new Set<string>()
  readingNotes.forEach((detail, index) => {
    const entry = book[index]
    expect(detail.number).toBe(entry.number)
    for (const note of [detail.image, detail.watch, detail.work, detail.relationship]) expect(note.trim()).not.toBe('')
    expect(detail.lines).toHaveLength(6)
    const paired = [detail.judgment, ...detail.lines.map((line) => {
      expect(line.watch.trim()).not.toBe('')
      checks.add(line.watch)
      return line.clauses
    })]
    const source = [entry.judgment, ...entry.lines]
    paired.forEach((clauses, row) => {
      expect(clauses.map((clause) => clause.original).join('')).toBe(source[row].original)
      expect(clauses.every((clause) => clause.plain.trim().length > 0)).toBe(true)
      count += clauses.length
    })
  })
  expect(count).toBe(542)
  expect(checks.size).toBe(384)
})
