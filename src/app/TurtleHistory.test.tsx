import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { loadRecords } from '../features/history/storage'
import { createRecordSnapshot } from '../features/history/snapshot'
import { RECORD_STORAGE_KEY } from '../features/history/types'
import { calculateThreePasses, classicSixRules } from '../rules'
import { formatTurtleRecordTime, positions } from '../features/turtle-casting/casting'
import { buildTurtleReadingPrompt } from '../features/turtle-casting/turtleReading'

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
  expect(screen.getByText(/^起卦时间/)).toHaveTextContent(formatTurtleRecordTime(first))
  expect(screen.getByText(/^起卦时间/)).toHaveTextContent(first.timeZone!)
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
  fireEvent.click(button(/^筛选/))
  expect(within(screen.getByRole('group', { name: '记录类型' })).getAllByRole('checkbox', { checked: true })).toHaveLength(4)
  const list = screen.getAllByRole('button').filter((item) => item.classList.contains('record-card'))
  expect(list.map((item) => item.querySelector('strong')?.textContent)).toEqual(['新龟壳事项', '新龟壳事项', '旧小六壬事项'])
  fireEvent.click(screen.getByRole('checkbox', { name: '龟壳摇卦' }))
  expect(button(/旧小六壬事项/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /新龟壳事项/ })).not.toBeInTheDocument()
  expect(screen.queryByLabelText(/排盘体系/)).not.toBeInTheDocument()
  const methods = within(screen.getByRole('group', { name: '起卦方式' }))
  const global = methods.getByRole('checkbox', { name: '全选起卦方式' })
  fireEvent.click(global)
  const six = within(methods.getByRole('group', { name: '六宫小六壬' }))
  fireEvent.click(six.getByRole('checkbox', { name: '数字' }))
  expect(six.getByRole('checkbox', { name: '全选六宫小六壬起卦方式' })).toBePartiallyChecked()
  expect(button(/旧小六壬事项/)).toBeInTheDocument()
  fireEvent.click(six.getByRole('checkbox', { name: '全选六宫小六壬起卦方式' }))
  expect(six.getByRole('checkbox', { name: '全选六宫小六壬起卦方式' })).toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: '龟壳摇卦' }))
  const turtleMethods = within(methods.getByRole('group', { name: '龟壳摇卦' }))
  fireEvent.click(turtleMethods.getByRole('checkbox', { name: '自动摇卦 · 六枚速起' }))
  expect(button(/旧小六壬事项/)).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /新龟壳事项/ })).toHaveLength(2)
  const reviews = within(screen.getByRole('group', { name: '复盘状态' }))
  fireEvent.click(reviews.getByRole('checkbox', { name: '全选复盘状态' }))
  fireEvent.click(reviews.getByRole('checkbox', { name: '不符合' }))
  expect(screen.queryByRole('button', { name: /旧小六壬事项/ })).not.toBeInTheDocument()
  fireEvent.click(reviews.getByRole('checkbox', { name: '未复盘' }))
  expect(button(/旧小六壬事项/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /新龟壳事项/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: '小六壬' }))
  expect(global).toBePartiallyChecked()
  expect(turtleMethods.getByRole('checkbox', { name: '自动摇卦 · 六枚速起' })).toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: '解梦' }))
  expect(screen.getByRole('checkbox', { name: '全选记录类型' })).toBePartiallyChecked()
  expect(methods.getAllByRole('checkbox', { name: /^全选/ })).toEqual([global])
  fireEvent.click(global)
  expect(global).toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: '全选记录类型' }))
  expect(methods.getAllByRole('checkbox', { name: /^全选/ })).toHaveLength(4)
  fireEvent.click(screen.getByRole('checkbox', { name: '小六壬' }))
  fireEvent.click(screen.getByRole('checkbox', { name: '解梦' }))
  expect(screen.getAllByRole('button', { name: /新龟壳事项/ })).toHaveLength(2)
  expect(screen.queryByRole('button', { name: /旧小六壬事项/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: '龟壳摇卦' }))
  expect(screen.getByRole('heading', { name: '没有符合条件的记录' })).toBeVisible()
})

it('用神候选可确认，规则返回保留排盘，刷新从历史还原并可改选', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const ui = render(<App />)
  go('龟壳摇卦')
  fireEvent.click(screen.getByRole('tab', { name: '手动录入' }))
  fireEvent.change(screen.getByLabelText('所问事项'), { target: { value: '合同进度' } })
  for (const position of positions) fireEvent.click(within(screen.getByRole('group', { name: position })).getByRole('button', { name: position === '四爻' ? '9' : '7' }))
  fireEvent.click(button('查看排盘'))

  expect(screen.getByText(/辛未土 父母/)).toBeInTheDocument()
  let use = await screen.findByRole('region', { name: '用神' })
  expect(within(use).getByText(/系统建议 · 父母/)).toBeInTheDocument()
  expect(within(use).getByText('用户尚未确认用神。')).toBeInTheDocument()
  expect(loadRecords().turtleRecords[0].useSpirit).toBeUndefined()
  expect(within(use).getByRole('radio', { name: /上爻.*静.*世/ })).toBeInTheDocument()
  fireEvent.click(within(use).getByRole('radio', { name: /三爻.*静.*应/ }))
  expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '父母', position: '三爻' })

  fireEvent.click(button('取用规则'))
  expect(window.location.hash).toBe('#liuyao-yongshen')
  expect(within(screen.getByRole('navigation', { name: '六爻解说目录' })).getByRole('button', { name: '用神取法' })).toHaveAttribute('aria-current', 'location')
  fireEvent.click(button('返回摇卦'))
  expect(screen.getByText('用户已确认 · 父母 · 三爻')).toBeInTheDocument()

  ui.unmount()
  render(<App />)
  go('记录')
  fireEvent.click(button(/合同进度/))
  expect(await screen.findByText('用户已确认 · 父母 · 三爻')).toBeInTheDocument()
  const explanation = screen.getByText('本卦排盘说明').closest('details')!
  explanation.open = true
  expect(explanation).toHaveTextContent('乾为天 → 风天小畜')
  expect(explanation).toHaveTextContent('乾宫属金')
  expect(explanation).toHaveTextContent('动爻状态：四爻')
  expect(explanation).toHaveTextContent('化爻 辛未土、父母')
  fireEvent.click(button('排盘规则'))
  expect(window.location.hash).toBe('#liuyao-chart-rules')
  expect(within(screen.getByRole('navigation', { name: '六爻解说目录' })).getByRole('button', { name: '排盘规则' })).toHaveAttribute('aria-current', 'location')
  expect(screen.getByRole('region', { name: '拿这一卦举例' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: '纳甲对照表' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: '六亲对照表' })).toBeInTheDocument()
  const advanced = document.getElementById('liuyao-advanced')!
  expect(within(advanced).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
    '找不到对应的爻（伏神）', '找到多条对应的爻（候选取舍）', '选定后怎么看这条爻（旺衰）',
  ])
  expect(advanced.querySelector('details')).toBeNull()
  expect(within(advanced).getByText(/三爻甲辰土和四爻辛未土都是妻财/)).toBeVisible()
  const palaceRules = document.getElementById('liuyao-chart-rules')!
  expect(palaceRules.lastElementChild).toHaveAttribute('id', 'liuyao-kin')
  expect(palaceRules.nextElementSibling).toHaveAttribute('id', 'liuyao-yongshen')
  fireEvent.click(button('返回历史详情'))
  use = screen.getByRole('region', { name: '用神' })
  fireEvent.click(within(use).getByRole('radio', { name: /上爻.*静.*世/ }))
  expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '父母', position: '上爻' })
  const prompt = buildTurtleReadingPrompt(loadRecords().turtleRecords[0])
  expect(prompt).toContain('系统用神建议（未自动确认）：父母')
  expect(prompt).toContain('用户已确认用神：父母 · 上爻')

  fireEvent.click(button('取用规则'))
  fireEvent.click(button('返回历史详情'))
  expect(screen.getByText('用户已确认 · 父母 · 上爻')).toBeInTheDocument()
})

it('六枚速起小畜的妻财候选各有核对线索，换场景保留原问题与选择', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  const previousClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<App />)
    go('龟壳摇卦')
    fireEvent.click(screen.getByRole('tab', { name: '手动录入' }))
    fireEvent.click(screen.getByRole('radio', { name: '六枚速起' }))
    fireEvent.change(screen.getByLabelText('所问事项'), { target: { value: '这笔回款怎么跟进？' } })
    for (let i = 1; i <= 6; i++) fireEvent.change(screen.getByLabelText(`第 ${i} 枚`), { target: { value: i === 4 ? 'front' : 'back' } })
    fireEvent.click(button('排卦'))

    expect(screen.getByRole('heading', { name: '本卦 风天小畜' })).toBeInTheDocument()
    expect(screen.getByText('此法不取动爻')).toBeInTheDocument()
    const body = await screen.findByRole('region', { name: '解读正文' })
    const use = within(body).getByRole('region', { name: '用神' })
    expect(within(use).getByText(/系统建议 · 妻财/)).toBeInTheDocument()
    fireEvent.click(within(use).getByRole('radio', { name: '三爻 · 甲辰土 · 妻财 · 动静不适用' }))
    expect(within(use).getByText(/己方的交付、验收材料和请款/)).toBeInTheDocument()
    expect(within(use).queryByText(/谁有付款权限/)).not.toBeInTheDocument()
    expect(within(use).getByText(/同类候选对照 · 四爻.*应/)).toBeInTheDocument()

    fireEvent.click(within(use).getByRole('radio', { name: '四爻 · 辛未土 · 妻财 · 动静不适用 · 应' }))
    expect(within(use).getByText(/谁有付款权限/)).toBeInTheDocument()
    expect(within(use).queryByText(/己方的交付、验收材料和请款/)).not.toBeInTheDocument()
    expect(within(use).getByText(/同类候选对照 · 三爻.*无世应标记/)).toBeInTheDocument()
    expect(within(body).queryByRole('heading', { name: '动爻解读' })).not.toBeInTheDocument()

    fireEvent.click(within(body).getByRole('radio', { name: '工作' }))
    fireEvent.change(within(body).getByLabelText('解读重点'), { target: { value: '发展机会' } })
    expect(within(body).getByText(/发展机会核对点 · 核对机会的门槛/)).toBeInTheDocument()
    fireEvent.click(within(body).getByRole('radio', { name: '财务' }))
    fireEvent.change(within(body).getByLabelText('解读重点'), { target: { value: '借贷与回款' } })
    expect(within(body).getByText(/借贷与回款核对点 · 围绕已提及的款项/)).toBeInTheDocument()
    expect(within(body).getByText('原问题 · 这笔回款怎么跟进？')).toBeInTheDocument()
    expect(within(use).getByText('用户已确认 · 妻财 · 四爻')).toBeInTheDocument()
    expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '妻财', position: '四爻' })

    fireEvent.click(screen.getByRole('tab', { name: 'AI 解读' }))
    fireEvent.click(button('复制提示词'))
    expect(await screen.findByText('提示词已复制')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('场景参考：财务 / 借贷与回款'))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('用户已确认用神：妻财 · 四爻'))

    fireEvent.click(screen.getByRole('tab', { name: '站内分析' }))
    expect(within(use).queryByRole('button', { name: '确认类别' })).not.toBeInTheDocument()
    fireEvent.change(within(use).getByLabelText('用神类别'), { target: { value: '兄弟' } })
    expect(within(use).getByText('用户已确认 · 兄弟（仅类别）')).toBeInTheDocument()
    expect(within(use).getByText(/取类依据.*兄弟姐妹/)).toBeInTheDocument()
    expect(within(use).getAllByRole('radio').length).toBeGreaterThan(1)
    expect(within(use).queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '兄弟' })
    fireEvent.click(screen.getByRole('tab', { name: 'AI 解读' }))
    await act(async () => { fireEvent.click(button('复制提示词')) })
    const updatedPrompt = writeText.mock.lastCall?.[0]
    expect(updatedPrompt).toContain('用户已确认用神：兄弟（仅确认类别）')
    expect(updatedPrompt).not.toContain('用户已确认用神：妻财 · 四爻')
  } finally {
    if (previousClipboard) Object.defineProperty(navigator, 'clipboard', previousClipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('手动选择妻财后，即使本卦缺项也显示已选类别与查找结果', async () => {
  render(<App />)
  go('龟壳摇卦')
  fireEvent.click(screen.getByRole('tab', { name: '手动录入' }))
  const values = [8, 8, 7, 7, 7, 8]
  positions.forEach((position, index) => fireEvent.click(within(screen.getByRole('group', { name: position })).getByRole('button', { name: String(values[index]) })))
  fireEvent.click(button('查看排盘'))
  expect(screen.getByRole('heading', { name: '本卦 泽山咸' })).toBeInTheDocument()
  const use = await screen.findByRole('region', { name: '用神' })
  expect(within(use).getByText('用户尚未确认用神。')).toBeInTheDocument()
  expect(within(use).queryAllByRole('radio')).toHaveLength(0)
  const category = within(use).getByLabelText('用神类别')
  fireEvent.change(category, { target: { value: '妻财' } })
  expect(category).toHaveValue('妻财')
  expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '妻财' })
  expect(within(use).getByText('用户已确认 · 妻财（仅类别）')).toBeInTheDocument()
  expect(within(use).queryByText(/所问对象尚不明确|用户尚未确认用神/)).not.toBeInTheDocument()
  expect(within(use).getByText(/本卦无妻财爻/)).toBeInTheDocument()
  expect(within(use).getByText('伏神候选')).toBeInTheDocument()
  const hidden = within(use).getByRole('radio', { name: /二爻.*丁卯木.*妻财.*伏神/ })
  fireEvent.click(hidden)
  expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '妻财', position: '二爻' })
  expect(buildTurtleReadingPrompt(loadRecords().turtleRecords[0])).toContain('用户已确认用神：妻财 · 二爻（伏神）')

  fireEvent.change(category, { target: { value: '父母' } })
  expect(within(use).getByText('请选择用神爻。')).toBeInTheDocument()
  const candidates = within(use).getAllByRole('radio')
  expect(candidates.length).toBeGreaterThan(1)
  fireEvent.click(candidates[0])
  expect(loadRecords().turtleRecords[0].useSpirit?.position).toBeDefined()
  fireEvent.change(category, { target: { value: '妻财' } })
  expect(within(use).queryByRole('radio', { checked: true })).not.toBeInTheDocument()
  expect(loadRecords().turtleRecords[0].useSpirit).toEqual({ kin: '妻财' })
  fireEvent.click(button('重新起卦'))
  positions.forEach((position, index) => fireEvent.click(within(screen.getByRole('group', { name: position })).getByRole('button', { name: String(values[index]) })))
  fireEvent.click(button('查看排盘'))
  expect(await screen.findByText('用户尚未确认用神。')).toBeInTheDocument()
  expect(loadRecords().turtleRecords).toHaveLength(2)
})
