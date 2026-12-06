import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { castHexagram, castRapidHexagram, type TurtleCastingRecord } from './casting'
import { TurtleCastingResult } from './TurtleCastingResult'
import { buildTurtleReadingPrompt, sceneTopicCheck } from './turtleReading'

const base = { version: 1, kind: 'turtle-casting', question: '现在适合推进吗？', castAt: '2026-12-03T00:00:00Z', timeZone: 'Asia/Shanghai' } as const
const moving: TurtleCastingRecord = { ...base, input: { mode: 'values', values: [9, 7, 9, 7, 7, 7] }, chart: castHexagram([9, 7, 9, 7, 7, 7]) }
const still: TurtleCastingRecord = { ...base, question: '', input: { mode: 'values', values: [7, 7, 7, 7, 7, 7] }, chart: castHexagram([7, 7, 7, 7, 7, 7]) }
const faces = ['back', 'back', 'back', 'back', 'back', 'back'] as const
const rapid: TurtleCastingRecord = { ...base, input: { mode: 'rapid', faces, moving: 'not-applicable' }, chart: castRapidHexagram(faces) }

it('立即排盘并标出动爻，逐条给出原文、白话和翻爻变化', async () => {
  render(<TurtleCastingResult record={moving} />)
  const table = within(screen.getByRole('table'))
  expect(table.getByRole('rowheader', { name: '初爻' }).closest('tr')).toHaveClass('turtle-moving-line')
  expect(table.getByRole('rowheader', { name: '三爻' }).closest('tr')).toHaveClass('turtle-moving-line')
  expect(screen.getByText('动爻 · 初爻、三爻')).toBeInTheDocument()
  const detail = within(await screen.findByRole('region', { name: '本卦解读' }))
  expect(detail.getByText('原问题 · 现在适合推进吗？')).toBeInTheDocument()
  const original = detail.getByText('卦辞原文 · 元亨，利貞。')
  const body = detail.getByRole('region', { name: '解读正文' })
  expect(body).not.toContainElement(original)
  expect(original.closest('.turtle-reading-summary')).not.toBeNull()
  expect(original.nextElementSibling).toHaveTextContent(/白话 · 有开创/)
  const changedTitle = detail.getByRole('heading', { name: /变卦解读/ })
  expect(changedTitle.nextElementSibling?.firstElementChild).toHaveTextContent(/^卦辞原文/)
  expect(changedTitle.nextElementSibling?.lastElementChild).toHaveTextContent(/^白话/)
  const list = detail.getAllByRole('listitem')
  expect(list[0]).toHaveTextContent('爻辞原文 · 潛龍，勿用。')
  expect(list[0]).toHaveTextContent('白话 · 潜龙')
  expect(list[1]).toHaveTextContent('爻辞原文 · 君子終日乾乾')
  expect(detail.getByText(/初爻由阳变阴，三爻由阳变阴/)).toBeInTheDocument()
  expect(detail.getByRole('heading', { name: /变卦解读/ })).toBeInTheDocument()
})

it.each([[still, '无动爻'], [rapid, '此法不取动爻']] as const)('%s 只呈现本卦解读', async (record, status) => {
  render(<TurtleCastingResult record={record} />)
  expect(screen.getByText(status)).toBeInTheDocument()
  const detail = within(await screen.findByRole('region', { name: '本卦解读' }))
  expect(detail.getByText('卦辞原文 · 元亨，利貞。')).toBeInTheDocument()
  expect(detail.queryByRole('heading', { name: /动爻解读|变卦解读/ })).not.toBeInTheDocument()
  if (!record.question) expect(buildTurtleReadingPrompt(record)).toContain('按通用卦义解读')
})

it('自动与手动同盘解读一致，提示词保留实际起卦方式', async () => {
  const { rerender } = render(<TurtleCastingResult record={rapid} />)
  const autoReading = (await screen.findByRole('tabpanel', { name: '站内分析' })).textContent
  const manual: TurtleCastingRecord = { ...rapid, input: { mode: 'rapid-manual', faces, moving: 'not-applicable' } }
  rerender(<TurtleCastingResult record={manual} />)
  expect(screen.getByRole('tabpanel', { name: '站内分析' }).textContent).toBe(autoReading)
  expect(buildTurtleReadingPrompt(rapid)).toContain('自动摇卦 · 六枚速起')
  expect(buildTurtleReadingPrompt(manual)).toContain('手动录入 · 六枚速起')
})

it('六枚速起地雷复直接显示卦辞和白话，保留不取动爻状态', async () => {
  const faces = ['back', 'front', 'front', 'front', 'front', 'front'] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'rapid', faces, moving: 'not-applicable' }, chart: castRapidHexagram(faces) }} />)
  expect(screen.getByRole('heading', { name: '本卦 地雷复' })).toBeInTheDocument()
  expect(within(screen.getByRole('table')).getAllByRole('img').map((line) => line.getAttribute('aria-label'))).toEqual(['阴', '阴', '阴', '阴', '阴', '阳'])
  expect(screen.getByText('此法不取动爻')).toBeInTheDocument()
  expect(await screen.findByText(/卦辞原文 · .*反復其道，七日來復/)).toBeInTheDocument()
  expect(screen.getByText(/事情有回转之机/)).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /动爻解读|变卦解读/ })).not.toBeInTheDocument()
})

it('三枚法地雷复初爻动变坤，显示复卦、复初九和坤卦的原文与白话', async () => {
  const values = [9, 8, 8, 8, 8, 8] as const
  const chart = castHexagram(values)
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart }} />)
  expect(screen.getByText('动爻 · 初爻')).toBeInTheDocument()
  expect(screen.getByText(/变卦 坤为地 · 第 2 卦/)).toBeInTheDocument()
  expect(await screen.findByText(/卦辞原文 · .*反復其道，七日來復/)).toBeInTheDocument()
  expect(screen.getByText(/事情有回转之机/)).toBeInTheDocument()
  expect(screen.getByText(/爻辞原文 · 不遠復，无祗悔/)).toBeInTheDocument()
  expect(screen.getByText(/偏离还不远就回来/)).toBeInTheDocument()
  expect(screen.getByText(/卦辞原文 · .*利牝馬之貞/)).toBeInTheDocument()
  expect(screen.getByText(/如母马般柔顺而持久/)).toBeInTheDocument()
  expect(screen.getByText('用六（附录）')).toBeInTheDocument()
  expect(screen.getByText(/下卦由震变为坤/)).toBeInTheDocument()
  expect(screen.getByText(/及时纠偏转到让已有调整被稳稳承接/)).toBeInTheDocument()
  expect(screen.getByText(/地在雷上，雷伏在地下/)).toBeInTheDocument()
})

it('复制原问题、已排结果、有出处的原文和解读限制', async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<TurtleCastingResult record={moving} />)
    fireEvent.click(await screen.findByRole('tab', { name: 'AI 解读' }))
    fireEvent.click(screen.getByRole('button', { name: '复制提示词' }))
    expect(await screen.findByText('提示词已复制')).toBeInTheDocument()
    const prompt = writeText.mock.calls[0][0]
    for (const part of ['现在适合推进吗？', '手动录入', '本卦：乾', '初爻、三爻', '变卦：', '元亨，利貞。', '潛龍，勿用。', '成立条件', '不要重排卦', '不要编造爻辞', '不把变卦当成确定结局']) {
      expect(prompt).toContain(part)
    }
  } finally {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('地雷复初九、六三同动变谦，场景结合本卦和两条实际动爻', async () => {
  const values = [9, 8, 6, 8, 8, 8] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart: castHexagram(values) }} />)
  expect(screen.getByText('动爻 · 初爻、三爻')).toBeInTheDocument()
  expect(screen.getByText(/变卦 地山谦 · 第 15 卦/)).toBeInTheDocument()
  const detail = within(await screen.findByRole('region', { name: '本卦解读' }))
  expect(detail.getByText(/合看提示 · 初爻、三爻同时变化/)).toBeInTheDocument()
  expect(detail.getByText(/初爻由阳变阴，三爻由阴变阳/)).toBeInTheDocument()
  expect(detail.getByText(/爻位说明 · 三爻是下卦震自下而上的第 3 爻，本卦为阴爻/)).toBeInTheDocument()
  expect(detail.getByText(/爻辞原文 · 頻復，厲无咎/)).toBeInTheDocument()
  fireEvent.click(detail.getByRole('radio', { name: '工作' }))
  expect(detail.getByText(/工作 · 核对偏离是否尚小/)).toBeInTheDocument()
  expect(detail.getByText(/三爻 · 区分每次复归的实际修正/)).toBeInTheDocument()
  fireEvent.click(detail.getByRole('radio', { name: '关系' }))
  expect(detail.getByText(/关系 · 观察对方是否用行动回到共同约定/)).toBeInTheDocument()
  expect(detail.getByText('原问题 · 现在适合推进吗？')).toBeInTheDocument()
})

it('六个动爻默认展开，卦图和复制按钮在独立正文滚动区外', async () => {
  const values = [9, 9, 9, 9, 9, 9] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart: castHexagram(values) }} />)
  const table = screen.getByRole('table')
  await screen.findByRole('tab', { name: 'AI 解读' })
  const body = screen.getByRole('tabpanel', { name: '站内分析' })
  expect(body).toHaveAttribute('tabindex', '0')
  expect(table.closest('.result-panel')).toHaveClass('turtle-result-chart')
  expect(body.closest('.result-panel')).toHaveClass('turtle-reading')
  expect(body.closest('.result-panel')).not.toBe(table.closest('.result-panel'))
  expect(body).not.toContainElement(table)
  const copy = screen.getByRole('button', { name: '复制提示词' })
  expect(body).not.toContainElement(copy)

  const summaries = within(body).getAllByText(/原文、白话和爻位/)
  expect(summaries).toHaveLength(6)
  expect(summaries.every((summary) => summary.closest('details')?.open)).toBe(true)
  expect(body.querySelectorAll('details[open]')).toHaveLength(10)
  fireEvent.click(summaries[0])
  expect(summaries[0].closest('details')).not.toHaveAttribute('open')
  const sources = within(body).getAllByRole('link', { name: '查阅《周易》原典' })
  expect(sources.map((link) => link.getAttribute('href'))).toEqual([
    'https://ctext.org/book-of-changes/kun',
    'https://ctext.org/book-of-changes/qian',
  ])
  fireEvent.scroll(body, { target: { scrollTop: 300 } })
  expect(screen.getByRole('table')).toBe(table)
  fireEvent.click(screen.getByRole('tab', { name: 'AI 解读' }))
  expect(screen.getAllByRole('button', { name: '复制提示词' })).toEqual([copy])
  expect(screen.getByRole('tabpanel', { name: 'AI 解读' })).not.toContainElement(copy)
  expect(screen.getByRole('region', { name: 'AI 解读内容' })).not.toContainElement(copy)
})

it('第 26 卦的结果标题使用山天大畜全名', () => {
  const values = [7, 7, 7, 8, 8, 7] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart: castHexagram(values) }} />)
  expect(screen.getByRole('heading', { name: '本卦 山天大畜' })).toBeInTheDocument()
})

it('财务重点默认整体，具体收支以原问题为依据，旧值可映射', () => {
  expect(sceneTopicCheck('财务', '工资年终奖')[0]).toBe('收入与进账')
  expect(sceneTopicCheck('财务', '回款')[0]).toBe('借贷与回款')
  expect(sceneTopicCheck('财务', '未知旧重点')[0]).toBe('整体财运')
  const prompt = (question: string) => buildTurtleReadingPrompt({ ...rapid, question }, '财务')
  const general = prompt('今年财运怎么样')
  expect(general).toContain('整体财运。可核对：对照已知收入、必要支出和期末可能留下的结余')
  expect(general).not.toContain('原问题核对点：')
  expect(prompt('今年能不能存下钱')).toContain('原问题核对点：存钱：')
  expect(prompt('年终奖能不能发下来')).toContain('原问题核对点：年终奖：')
})

it('卦盘操作在滚动区外，复制 toast 自动消失且保留正文滚动位置', async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<TurtleCastingResult record={moving} onBack={vi.fn()} onReset={vi.fn()} />)
    const chart = screen.getByRole('region', { name: '卦盘内容' })
    expect(chart).toContainElement(screen.getByRole('table'))
    for (const name of ['返回起卦', '重新起卦']) {
      const action = screen.getByRole('button', { name })
      expect(chart).not.toContainElement(action)
      expect(chart.parentElement).toContainElement(action)
    }

    fireEvent.click(await screen.findByRole('tab', { name: 'AI 解读' }))
    const body = screen.getByRole('region', { name: 'AI 解读内容' })
    const copy = screen.getByRole('button', { name: '复制提示词' })
    const time = screen.getByText(/^起卦时间/)
    expect(body).not.toContainElement(time)
    expect(chart.parentElement).toContainElement(time)
    expect(time).toHaveTextContent('2026/12/03 08:00（Asia/Shanghai）')
    expect(time.nextElementSibling).toContainElement(screen.getByRole('button', { name: '返回起卦' }))
    body.scrollTop = 125
    vi.useFakeTimers()
    await act(async () => { fireEvent.click(copy) })
    const toast = screen.getByText('提示词已复制')
    expect(body).not.toContainElement(toast)
    expect(toast.parentElement).toBe(document.body)
    expect(screen.getByText(/^起卦时间/)).toBe(time)
    expect(body.scrollTop).toBe(125)
    act(() => vi.advanceTimersByTime(1000))
    await act(async () => { fireEvent.click(copy) })
    act(() => vi.advanceTimersByTime(1000))
    expect(toast).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(500))
    expect(toast).not.toBeInTheDocument()

    await act(async () => { fireEvent.click(copy) })
    expect(screen.getByText(/自动复制失败/)).toBeInTheDocument()
    expect((screen.getByLabelText('可手动复制的提示词') as HTMLTextAreaElement).value).toContain('原始所问事项')
    expect(body.scrollTop).toBe(125)
  } finally {
    vi.useRealTimers()
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('地泽临变地山谦，按当前排盘拆解初爻并复用纳甲、世应和用神规则', () => {
  const values = [9, 9, 6, 8, 8, 8] as const
  const chart = castHexagram(values)
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart }} />)

  expect(screen.getByRole('heading', { name: '本卦 地泽临' })).toBeInTheDocument()
  expect(screen.getByText(/变卦 地山谦 · 第 15 卦/)).toBeInTheDocument()
  expect(chart.movingLines).toEqual(['初爻', '二爻', '三爻'])
  const card = screen.getByRole('region', { name: '卦盘内容' })
  const board = card.querySelector('.turtle-najia-table')!
  expect(within(board as HTMLElement).getByRole('row', { name: /初爻/ })).toHaveTextContent(/9.*丁巳火 父母.*动.*丙辰土 兄弟/)
  expect(within(board as HTMLElement).getByRole('row', { name: /二爻/ })).toHaveTextContent(/丁卯木 官鬼.*世.*丙午火 父母/)
  expect(within(board as HTMLElement).getByRole('row', { name: /三爻/ })).toHaveTextContent(/6.*丁丑土 兄弟.*动.*丙申金 子孙/)
  expect(within(board as HTMLElement).getByRole('row', { name: /五爻/ })).toHaveTextContent(/癸亥水 妻财.*应/)
  const explanation = within(card).getByText('本卦排盘说明').closest('details')!
  expect(explanation).not.toHaveAttribute('open')
  explanation.open = true
  expect(explanation).toHaveTextContent(/本次排盘 · 地泽临 → 地山谦/)
  expect(explanation).toHaveTextContent(/坤宫属土 · 二世 · 二爻为世、五爻为应。动爻状态：初爻、二爻、三爻/)
  expect(explanation).toHaveTextContent(/初爻 · 爻值 9 · 阳爻（整线） → 阴爻（断线）。本爻 丁巳火、父母/)
  expect(explanation).toHaveTextContent(/化爻 丙辰土、兄弟.*与宫五行土相同/)
  expect(explanation).toHaveTextContent(/三爻 · 爻值 6 · 阴爻（断线） → 阳爻（整线）。本爻 丁丑土、兄弟.*化爻 丙申金、子孙/)
  expect(explanation).not.toHaveTextContent(/查纳甲表|比如/)
})

it('无动爻的本卦说明只列实际静爻', () => {
  render(<TurtleCastingResult record={still} />)
  const explanation = screen.getByText('本卦排盘说明').closest('details')!
  explanation.open = true
  expect(explanation).toHaveTextContent(/无动爻/)
  expect(explanation).toHaveTextContent(/初爻 · 爻值 7 · 阳爻（整线） · 静/)
  expect(explanation).not.toHaveTextContent(/化爻|→/)
})

it('初爻、上爻分别展开并跳到对应解读，左侧卦盘不滚动', async () => {
  const values = [9, 7, 7, 7, 7, 9] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart: castHexagram(values) }} />)
  const chartBody = screen.getByRole('region', { name: '卦盘内容' })
  const reading = await screen.findByRole('region', { name: '解读正文' })
  const top = within(chartBody).getByRole('button', { name: '上爻' })
  const bottom = within(chartBody).getByRole('button', { name: '初爻' })
  expect(within(chartBody).getByRole('rowheader', { name: '二爻' })).toHaveTextContent('二爻')
  expect(within(chartBody).queryByRole('button', { name: '二爻' })).not.toBeInTheDocument()

  reading.style.overflowY = 'auto'
  Object.defineProperties(reading, { scrollHeight: { configurable: true, value: 2000 }, clientHeight: { configurable: true, value: 300 } })
  vi.spyOn(reading, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 220, 300))
  const topTitle = document.getElementById(top.getAttribute('aria-controls')!)!.querySelector('summary')!
  const bottomTitle = document.getElementById(bottom.getAttribute('aria-controls')!)!.querySelector('summary')!
  vi.spyOn(topTitle, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 720 - reading.scrollTop, 220, 24))
  vi.spyOn(bottomTitle, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 360 - reading.scrollTop, 220, 24))
  topTitle.closest('details')!.open = false
  bottomTitle.closest('details')!.open = false

  chartBody.scrollTop = 30
  vi.useFakeTimers()
  try {
    fireEvent.click(bottom)
    expect(bottomTitle).toHaveTextContent(/^初爻/)
    expect(bottomTitle.closest('details')).toHaveAttribute('open')
    expect(topTitle.closest('details')).not.toHaveAttribute('open')
    expect(bottomTitle).toHaveFocus()
    expect(bottomTitle).toHaveClass('turtle-moving-target')
    expect(reading.scrollTop).toBe(252)

    fireEvent.click(top)
    expect(topTitle).toHaveTextContent(/^上爻/)
    expect(topTitle.closest('details')).toHaveAttribute('open')
    expect(topTitle).toHaveFocus()
    expect(topTitle).toHaveClass('turtle-moving-target')
    expect(bottomTitle).not.toHaveClass('turtle-moving-target')
    expect(reading.scrollTop).toBe(612)
    expect(chartBody.scrollTop).toBe(30)
    act(() => vi.advanceTimersByTime(1400))
    expect(topTitle).not.toHaveClass('turtle-moving-target')

    reading.style.overflowY = 'visible'
    const pageScroll = vi.fn()
    bottomTitle.scrollIntoView = pageScroll
    fireEvent.click(bottom)
    expect(pageScroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    expect(chartBody.scrollTop).toBe(30)
  } finally {
    vi.useRealTimers()
  }
})

it('天山遁的历史详情显示已选伏神和对应飞神，缺时间时不计算旺衰', async () => {
  const values = [8, 8, 7, 7, 7, 7] as const
  render(<TurtleCastingResult record={{
    ...base, castAt: undefined, timeZone: undefined, input: { mode: 'values', values },
    chart: castHexagram(values), useSpirit: { kin: '子孙', position: '初爻' },
  }} />)
  const useSpirit = await screen.findByRole('region', { name: '用神' })
  expect(within(useSpirit).getByText('伏神候选')).toBeInTheDocument()
  expect(within(useSpirit).getByText(/甲子水.*子孙.*伏神/)).toBeInTheDocument()
  expect(within(useSpirit).getByText(/丙辰土.*飞神土克伏神水/)).toBeInTheDocument()
  expect(within(useSpirit).getByText('缺少起卦时间，无法计算旺衰')).toBeInTheDocument()
})

it.each([
  { question: '钥匙找不到了', topic: '寻物', clue: '最后一次确认的位置', otherClue: '最后联系时间', chartNote: '物品位置以实际找到或可核实的线索为准', risk: false },
  { question: '联系不上家人', topic: '寻人', clue: '最后联系时间', otherClue: '最后一次确认的位置', chartNote: '不用来判断具体去向或安危', risk: true },
])('新场景按原问题进入 $topic 分支，页面和提示词一致', async ({ question, topic, clue, otherClue, chartNote, risk }) => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const writeText = vi.fn().mockResolvedValue(undefined)
  const onUseSpirit = vi.fn()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<TurtleCastingResult record={{ ...rapid, question, useSpirit: { kin: '子孙', position: '初爻' } }} onUseSpirit={onUseSpirit} />)
    const body = await screen.findByRole('region', { name: '解读正文' })
    const reading = within(body)
    fireEvent.click(reading.getByRole('radio', { name: '寻物／寻人' }))
    const focus = reading.getByLabelText('解读重点')
    expect(focus).toHaveValue(topic)
    expect(within(focus).getAllByRole('option').map((option) => option.textContent)).toEqual(['寻物', '寻人'])
    expect(reading.getByText(`原问题 · ${question}`)).toBeInTheDocument()
    const facts = reading.getByText('已知事实与待核对线索').parentElement!
    const chart = reading.getByText('卦象提示').parentElement!
    expect(facts).toHaveTextContent(clue)
    expect(facts).not.toHaveTextContent(otherClue)
    expect(chart).toHaveTextContent(chartNote)
    expect(Boolean(reading.queryByText(/及时联系可能知情的亲友及当地警方/))).toBe(risk)
    expect(reading.getByText('用户已确认 · 子孙 · 初爻')).toBeInTheDocument()
    expect(onUseSpirit).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('tab', { name: 'AI 解读' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '复制提示词' })) })
    fireEvent.click(screen.getByRole('tab', { name: '站内分析' }))
    const prompt = writeText.mock.lastCall?.[0]
    expect(prompt).toContain(`原始所问事项：${question}`)
    expect(prompt).toContain(`场景参考：寻物／寻人 / ${topic}`)
    expect(prompt).toContain(clue)
    expect(prompt).not.toContain(otherClue)
    expect(prompt).toContain(chartNote)
    expect(prompt).toContain('用户已确认用神：子孙 · 初爻')
    expect(prompt?.includes('当地警方')).toBe(risk)

    fireEvent.change(focus, { target: { value: topic === '寻物' ? '寻人' : '寻物' } })
    expect(reading.getByText('已知事实与待核对线索').parentElement).toHaveTextContent(otherClue)
    expect(reading.getByText(`原问题 · ${question}`)).toBeInTheDocument()
  } finally {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})
