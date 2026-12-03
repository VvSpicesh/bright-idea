import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { castHexagram, castRapidHexagram, type TurtleCastingRecord } from './casting'
import { TurtleCastingResult } from './TurtleCastingResult'
import { buildTurtleReadingPrompt } from './turtleReading'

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
  expect(detail.getByText('卦辞原文 · 元亨，利貞。')).toBeInTheDocument()
  expect(detail.getByText(/整体卦义 · 有开创/)).toBeInTheDocument()
  const list = detail.getAllByRole('listitem')
  expect(list[0]).toHaveTextContent('爻辞原文 · 潛龍，勿用。')
  expect(list[0]).toHaveTextContent('白话说明 · 潜龙')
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
  const autoReading = (await screen.findByRole('region', { name: '本卦解读' })).textContent
  const manual: TurtleCastingRecord = { ...rapid, input: { mode: 'rapid-manual', faces, moving: 'not-applicable' } }
  rerender(<TurtleCastingResult record={manual} />)
  expect(screen.getByRole('region', { name: '本卦解读' }).textContent).toBe(autoReading)
  expect(buildTurtleReadingPrompt(rapid)).toContain('自动摇卦 · 六枚速起')
  expect(buildTurtleReadingPrompt(manual)).toContain('手动录入 · 六枚速起')
})

it('六枚速起地雷复直接显示卦辞和白话，保留不取动爻状态', async () => {
  const faces = ['back', 'front', 'front', 'front', 'front', 'front'] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'rapid', faces, moving: 'not-applicable' }, chart: castRapidHexagram(faces) }} />)
  expect(screen.getByRole('heading', { name: '本卦 地雷复' })).toBeInTheDocument()
  expect(within(screen.getByRole('table')).getAllByRole('img').map((line) => line.getAttribute('aria-label'))).toEqual(['阴', '阴', '阴', '阴', '阴', '阳'])
  expect(screen.getByText('此法不取动爻')).toBeInTheDocument()
  expect(await screen.findByText(/反復其道，七日來復/)).toBeInTheDocument()
  expect(screen.getByText(/事情有回转之机/)).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /动爻解读|变卦解读/ })).not.toBeInTheDocument()
})

it('三枚法地雷复初爻动变坤，显示复卦、复初九和坤卦的原文与白话', async () => {
  const values = [9, 8, 8, 8, 8, 8] as const
  const chart = castHexagram(values)
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart }} />)
  expect(screen.getByText('动爻 · 初爻')).toBeInTheDocument()
  expect(screen.getByText(/变卦 坤为地 · 第 2 卦/)).toBeInTheDocument()
  expect(await screen.findByText(/反復其道，七日來復/)).toBeInTheDocument()
  expect(screen.getByText(/事情有回转之机/)).toBeInTheDocument()
  expect(screen.getByText(/不遠復，无祗悔/)).toBeInTheDocument()
  expect(screen.getByText(/偏离还不远就回来/)).toBeInTheDocument()
  expect(screen.getByText(/利牝馬之貞/)).toBeInTheDocument()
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
    fireEvent.click(await screen.findByRole('button', { name: '复制解读提示词' }))
    expect(await screen.findByText('解读提示词已复制')).toBeInTheDocument()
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
  const button = await screen.findByRole('button', { name: '复制解读提示词' })
  const body = screen.getByRole('region', { name: '解读正文' })
  expect(body).toHaveAttribute('tabindex', '0')
  expect(table.closest('.result-panel')).toHaveClass('turtle-result-chart')
  expect(body.closest('.result-panel')).toHaveClass('turtle-reading')
  expect(body.closest('.result-panel')).not.toBe(table.closest('.result-panel'))
  expect(body).not.toContainElement(table)
  expect(body).not.toContainElement(button)
  expect(button.closest('.turtle-reading-toolbar')).toContainElement(screen.getByRole('heading', { name: '本卦解读' }))
  const summaries = within(body).getAllByText(/原文、白话和爻位/)
  expect(summaries).toHaveLength(6)
  expect(summaries.every((summary) => summary.closest('details')?.open)).toBe(true)
  expect(body.querySelectorAll('details[open]')).toHaveLength(10)
  fireEvent.click(summaries[0])
  expect(summaries[0].closest('details')).not.toHaveAttribute('open')
  const lastSource = within(body).getAllByRole('link', { name: '查阅《周易》原典' }).at(-1)
  expect(lastSource).toHaveAttribute('href', 'https://ctext.org/book-of-changes/kun')
  fireEvent.scroll(body, { target: { scrollTop: 300 } })
  expect(screen.getByRole('table')).toBe(table)
  expect(screen.getByRole('button', { name: '复制解读提示词' })).toBe(button)
})

it('第 26 卦的结果标题使用山天大畜全名', () => {
  const values = [7, 7, 7, 8, 8, 7] as const
  render(<TurtleCastingResult record={{ ...base, input: { mode: 'values', values }, chart: castHexagram(values) }} />)
  expect(screen.getByRole('heading', { name: '本卦 山天大畜' })).toBeInTheDocument()
})
