import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { loadRecords } from '../features/history/storage'
import { createRecordSnapshot } from '../features/history/snapshot'
import { RECORD_STORAGE_KEY } from '../features/history/types'
import { calculateThreePasses, classicSixRules } from '../rules'
import { positions } from '../features/turtle-casting/casting'

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const go = (name: string) => fireEvent.click(within(screen.getByRole('navigation', { name: '主要导航' })).getByRole('button', { name }))

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})
afterEach(() => vi.restoreAllMocks())

it.each([
  ['自动摇卦', '三枚逐爻', 'auto', '动爻 · 初爻、二爻、三爻、四爻、五爻、上爻'],
  ['自动摇卦', '六枚速起', 'rapid', '此法不取动爻'],
  ['手动录入', '三枚逐爻', 'mixed', '无动爻'],
  ['手动录入', '六枚速起', 'rapid-manual', '此法不取动爻'],
] as const)('%s %s 只在排卦后保存，刷新后可从历史还原', async (entry, method, inputMode, status) => {
  const random = vi.spyOn(crypto, 'getRandomValues').mockImplementation((buffer) => buffer)
  const ui = render(<App />)
  go('龟壳摇卦')
  fireEvent.click(screen.getByRole('tab', { name: entry }))
  fireEvent.click(screen.getByRole('radio', { name: method }))
  fireEvent.change(screen.getByLabelText('所问事项'), { target: { value: '历史测试事项' } })
  if (entry === '自动摇卦') {
    fireEvent.click(screen.getByLabelText('减少动态效果'))
    if (method === '三枚逐爻') {
      fireEvent.click(button('摇初爻'))
      for (let i = 1; i < 6; i++) fireEvent.click(button('摇下一爻'))
    } else fireEvent.click(button('摇六枚铜钱'))
  } else if (method === '三枚逐爻') {
    for (const position of positions) fireEvent.click(within(screen.getByRole('group', { name: position })).getByRole('button', { name: '7' }))
  } else {
    for (let i = 1; i <= 6; i++) fireEvent.change(screen.getByLabelText(`第 ${i} 枚`), { target: { value: 'back' } })
  }
  expect(loadRecords().turtleRecords).toHaveLength(0)
  const submit = entry === '手动录入' && method === '三枚逐爻' ? '查看排盘' : '排卦'
  fireEvent.click(button(submit))
  const first = loadRecords().turtleRecords[0]
  expect(first).toMatchObject({ question: '历史测试事项', input: { mode: inputMode }, timeZone: expect.any(String), castAt: expect.any(String) })
  expect(screen.getByText(status)).toBeInTheDocument()
  fireEvent.click(button('返回起卦'))
  fireEvent.click(button(submit))
  expect(loadRecords().turtleRecords.map((record) => record.id)).toEqual([first.id])

  ui.unmount()
  const calls = random.mock.calls.length
  render(<App />)
  go('记录')
  fireEvent.click(button(/历史测试事项/))
  expect(screen.getByRole('heading', { name: '本卦 乾为天' })).toBeInTheDocument()
  expect(screen.getByText(status)).toBeInTheDocument()
  expect(await screen.findByText('原问题 · 历史测试事项')).toBeInTheDocument()
  expect(random).toHaveBeenCalledTimes(calls)
  expect(loadRecords().turtleRecords[0].chart).toEqual(first.chart)
})

it('同一浏览器保留旧小六壬记录，混合倒序和类型筛选正确', () => {
  const old = createRecordSnapshot({
    id: 'old', runId: 'old-run', question: '旧小六壬事项', createdAt: '2026-01-01T00:00:00.000Z',
    ruleSystem: classicSixRules, result: calculateThreePasses(classicSixRules, [1n, 2n, 3n]), source: { method: 'number' },
  })
  localStorage.setItem(RECORD_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, records: [old] }))
  render(<App />)
  go('龟壳摇卦')
  fireEvent.click(screen.getByRole('radio', { name: '六枚速起' }))
  fireEvent.click(screen.getByLabelText('减少动态效果'))
  fireEvent.change(screen.getByLabelText('所问事项'), { target: { value: '新龟壳事项' } })
  fireEvent.click(button('摇六枚铜钱'))
  fireEvent.click(button('排卦'))
  const firstId = loadRecords().turtleRecords[0].id
  fireEvent.click(button('重新起卦'))
  fireEvent.click(button('摇六枚铜钱'))
  fireEvent.click(button('排卦'))
  expect(loadRecords().turtleRecords).toHaveLength(2)
  expect(loadRecords().turtleRecords.some((record) => record.id !== firstId)).toBe(true)
  expect(loadRecords().records[0]).toEqual(old)
  go('记录')
  const filter = screen.getByLabelText('记录类型')
  expect(filter).toHaveValue('all')
  const list = screen.getAllByRole('button').filter((item) => item.classList.contains('record-card'))
  expect(list.map((item) => item.querySelector('strong')?.textContent)).toEqual(['新龟壳事项', '新龟壳事项', '旧小六壬事项'])
  fireEvent.change(filter, { target: { value: 'small' } })
  expect(button(/旧小六壬事项/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /新龟壳事项/ })).not.toBeInTheDocument()
  fireEvent.change(filter, { target: { value: 'turtle' } })
  expect(screen.getAllByRole('button', { name: /新龟壳事项/ })).toHaveLength(2)
  expect(screen.queryByRole('button', { name: /旧小六壬事项/ })).not.toBeInTheDocument()
})
