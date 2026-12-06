import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { ResultReadingTabs } from '../components/InlineAiInterpretation'
import { TurtleCastingResult } from '../features/turtle-casting/TurtleCastingResult'
import { castHexagram } from '../features/turtle-casting/casting'
import { aiInterpretationEndpoint, validateAiInterpretation } from '../features/ai/interpretationClient'
import { buildSmallAiContext } from '../features/ai/aiPrompt'
import { buildDreamAiContext } from '../features/dream/dreamReading'

const aiTab = () => screen.getByRole('tab', { name: 'AI 解读' })
const ollama = (paragraphs: string[]) => new Response(JSON.stringify({ message: { content: JSON.stringify({ paragraphs }) } }))
const readBody = (request: ReturnType<typeof vi.fn>) => JSON.parse(request.mock.lastCall?.[1].body)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  localStorage.clear()
})

it('小六壬固定使用原问题与三传，非法格式可重试', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(ollama(['# 标题']))
    .mockResolvedValueOnce(ollama(['大安提示先稳定条件，留连提醒中途核实阻碍，速喜提示条件明确后可适时推进。']))
  vi.stubGlobal('fetch', request)
  const context = {
    question: '这个项目怎样推进？', systemName: '六宫小六壬', inputMethod: '三数起课', originalInput: '1、2、2',
    passes: [
      { name: '大安', element: '木', keywords: ['安稳'] },
      { name: '留连', element: '土', keywords: ['拖延'] },
      { name: '速喜', element: '火', keywords: ['迅速'] },
    ],
  }
  render(<ResultReadingTabs task="small" context={buildSmallAiContext(context)}><p>小六壬程序结果</p></ResultReadingTabs>)
  expect(screen.getByRole('tab', { name: '站内分析', selected: true })).toBeVisible()
  expect(screen.getByText('小六壬程序结果')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'AI 解读' })).not.toBeInTheDocument()
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  fireEvent.click(aiTab())
  expect(await screen.findByRole('alert')).toHaveTextContent('暂时无法生成 AI 解读')
  const { model, messages } = readBody(request)
  expect(model).toBe('qwen3.5:4b')
  expect(messages[1].content).toEqual(expect.stringContaining('原始所问事项：这个项目怎样推进？'))
  for (const text of ['初传：大安', '中传：留连', '末传：速喜', '关键词：安稳']) expect(messages[1].content).toContain(text)
  fireEvent.click(screen.getByRole('button', { name: '重试' }))
  expect(await screen.findByText(/大安提示先稳定条件/)).toBeVisible()
})

it('龟壳摇卦：大畜变泰保留原盘，财运请求不填造收支', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(ollama(['大畜提示先积累和约束，变泰可对照资源能否流转。今年可先核对实际进账与必要开支，再判断可留结余。']))
  vi.stubGlobal('fetch', request)
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const values = [7, 7, 7, 8, 8, 9] as const
  render(<TurtleCastingResult record={{
    version: 1, kind: 'turtle-casting', chart: castHexagram(values), input: { mode: 'values', values },
    question: '今年财运怎么样？', useSpirit: { kin: '妻财' },
  }} />)
  expect(screen.getByRole('heading', { name: '本卦 山天大畜' })).toBeVisible()
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  const header = screen.getByRole('heading', { name: '本卦解读' })
  const copy = screen.getByRole('button', { name: '复制提示词' })
  const analysis = screen.getByRole('tabpanel', { name: '站内分析' })
  expect(analysis).not.toContainElement(header)

  expect(analysis).not.toContainElement(screen.getAllByText(/^卦辞原文 ·/)[0])
  fireEvent.click(aiTab())
  expect(header).toBeVisible()
  expect(screen.getAllByRole('button', { name: /复制.*提示词/ })).toEqual([copy])
  expect(copy).toHaveTextContent('复制提示词')
  expect(screen.getByRole('region', { name: 'AI 解读内容' })).not.toContainElement(copy)
  await screen.findByRole('alert')
  await act(async () => { fireEvent.click(copy) })
  expect(writeText.mock.lastCall?.[0]).toContain('原始所问事项：今年财运怎么样？')
  expect(writeText.mock.lastCall?.[0]).toContain('变卦：地天泰')
  expect(screen.getByRole('heading', { name: '本卦 山天大畜' })).toBeVisible()
  const { messages } = readBody(request)
  expect(messages[0].content).toContain('旺衰未计算时，略去旺衰分析')
  expect(messages[1].content).not.toMatch(/月建|日辰|旺衰|本卦场景观察/)
  for (const text of ['今年财运怎么样？', '山天大畜', '地天泰', '上爻爻辞原文', '用户已确认用神：妻财（仅确认类别）', '候选爻']) expect(messages[1].content).toContain(text)
  fireEvent.click(screen.getByRole('button', { name: '重试' }))
  expect(await screen.findByText(/大畜提示先积累/)).toBeVisible()
})

it('同一梦从安心转为害怕，旧响应不能覆盖新结果', async () => {
  window.history.replaceState(null, '', window.location.pathname)
  let finishOld!: (response: Response) => void
  const request = vi.fn()
    .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishOld = resolve }))
    .mockResolvedValueOnce(ollama(['铃响前的考试场景可能让你留意时间压力。你写下害怕，哪些细节与这种感受更接近，可以由你核对。']))
  vi.stubGlobal('fetch', request)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '解梦' }))
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: '我在学校考试，又掉牙了。最后铃声响了。' } })
  fireEvent.click(screen.getByRole('button', { name: '安心' }))
  fireEvent.click(screen.getByRole('button', { name: '解读梦境' }))
  fireEvent.click(aiTab())
  expect(screen.getByRole('status')).toHaveTextContent('AI 解读中')
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('tab', { name: '站内分析' }))
  fireEvent.click(aiTab())
  expect(request).toHaveBeenCalledTimes(1)
  const first = request.mock.lastCall?.[1]
  const { format, messages } = readBody(request)
  expect(format.properties.paragraphs.maxItems).toBe(1)
  expect(messages[0].content).toContain('约 80～150 字')
  expect(messages[0].content).toContain('全文不要提问、反问或邀请补充')
  expect(messages[1].content).toBe('梦境原文：\n我在学校考试，又掉牙了。最后铃声响了。\n\n用户已选感受：\n安心')
  fireEvent.click(screen.getByRole('button', { name: '安心' }))
  fireEvent.click(screen.getByRole('button', { name: '害怕' }))
  expect(first?.signal.aborted).toBe(true)
  expect(await screen.findByText(/你写下害怕/)).toBeVisible()
  expect(request).toHaveBeenCalledTimes(2)
  expect(readBody(request).messages[1].content).toContain('用户已选感受：\n害怕')
  await act(async () => finishOld(ollama(['旧的安心解读。'])))
  expect(screen.queryByText('旧的安心解读。')).not.toBeInTheDocument()
})

it('解梦仅接受一段正文，不接受提问或邀请补充', () => {
  for (const paragraphs of [['第一段', '第二段'], ['你当时害怕吗？'], ['欢迎继续补充细节。']]) {
    expect(() => validateAiInterpretation({ paragraphs }, 'dream')).toThrow('格式')
  }
})

it('只在本机已保存的历史中读取 AI 正文，浏览旧记录不会请求', async () => {
  window.history.replaceState(null, '', window.location.pathname)
  const text = '好友一起躲避再救出全校，可能呈现从避险到互相支持的转折。'
  const request = vi.fn().mockResolvedValueOnce(ollama([text]))
  vi.stubGlobal('fetch', request)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '解梦' }))
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: '学校发生感染，我与好友躲避，后来救了全校。' } })
  fireEvent.click(screen.getByRole('button', { name: '解读梦境' }))
  fireEvent.click(aiTab())
  expect(await screen.findByText(text)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '记录' }))
  fireEvent.click(screen.getByText('学校发生感染，我与好友躲避，后来救了全校。'))
  fireEvent.click(aiTab())
  expect(screen.getByText(text)).toBeVisible()
  expect(request).toHaveBeenCalledTimes(1)
})

it('打开没有已存正文的历史结果时不自动请求', async () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<ResultReadingTabs task="small" history recordKey="old-record" context="旧盘"><p>旧盘</p></ResultReadingTabs>)
  fireEvent.click(aiTab())
  expect(screen.getByText('此记录暂无 AI 解读。')).toBeVisible()
  expect(request).not.toHaveBeenCalled()
})

it('小六壬起课成功即发送请求，动画和页签切换不重复发送', async () => {
  window.history.replaceState(null, '', window.location.pathname)
  let complete!: (response: Response) => void
  const request = vi.fn(() => new Promise<Response>((resolve) => { complete = resolve }))
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(<App />)
  fireEvent.change(screen.getByLabelText(/所问事项/), { target: { value: '如何推进项目？' } })
  for (let index = 1; index <= 3; index += 1) {
    fireEvent.click(screen.getByLabelText(`第${index}数`))
    fireEvent.click(screen.getByRole('button', { name: '输入1' }))
    if (index < 3) fireEvent.click(screen.getByRole('button', { name: '下一项' }))
  }
  fireEvent.click(screen.getByRole('button', { name: '开始起课' }))
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  expect(readBody(request).messages[1].content).toContain('原始所问事项：如何推进项目？')
  const initialCopy = screen.getByRole('button', { name: '复制提示词' })
  await act(async () => { fireEvent.click(initialCopy) })
  expect(writeText.mock.lastCall?.[0]).toContain('原始所问事项：如何推进项目？')
  fireEvent.click(screen.getByRole('button', { name: '跳过动画' }))
  expect(screen.getByRole('tab', { name: '站内分析', selected: true })).toBeVisible()
  fireEvent.click(aiTab())
  expect(screen.getByText('AI 解读中')).toBeVisible()
  const copies = screen.getAllByRole('button', { name: /复制.*提示词/ })
  expect(copies).toEqual([initialCopy])
  await act(async () => { fireEvent.click(copies[0]) })
  expect(writeText.mock.lastCall?.[0]).toContain('原始所问事项：如何推进项目？')
  expect(writeText.mock.lastCall?.[0]).toContain('初传：大安')
  expect(screen.getByText('提示词已复制')).toBeVisible()
  await act(async () => complete(ollama(['三传均为大安，可先确认已有条件。'])))
  expect(await screen.findByText('三传均为大安，可先确认已有条件。')).toBeVisible()
  expect(screen.getByRole('heading', { name: '如何推进项目？' })).toBeVisible()
  expect(request).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: '重新起课' }))
  expect(screen.queryByRole('button', { name: '复制提示词' })).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText(/所问事项/), { target: { value: '下一次合作怎么做？' } })
  fireEvent.click(screen.getByRole('button', { name: '开始起课' }))
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '复制提示词' })) })
  expect(writeText.mock.lastCall?.[0]).toContain('原始所问事项：下一次合作怎么做？')
  expect(writeText.mock.lastCall?.[0]).not.toContain('如何推进项目？')
})

it('连续改选场景和解读重点只请求最终输入，回到已解读的场景复用正文', async () => {
  const values = [7, 7, 7, 8, 8, 9] as const
  const request = vi.fn()
    .mockResolvedValueOnce(ollama(['通用分析应先核对原问题。']))
    .mockResolvedValueOnce(ollama(['报酬和实际支出应分别核对。']))
  vi.stubGlobal('fetch', request)
  render(<TurtleCastingResult record={{
    version: 1, kind: 'turtle-casting', chart: castHexagram(values), input: { mode: 'values', values },
    question: '今年财运怎么样？',
  }} />)
  fireEvent.click(await screen.findByRole('tab', { name: 'AI 解读' }))
  expect(await screen.findByText('通用分析应先核对原问题。')).toBeVisible()
  fireEvent.click(screen.getByRole('tab', { name: '站内分析' }))
  fireEvent.click(screen.getByRole('radio', { name: '工作' }))
  fireEvent.click(screen.getByRole('radio', { name: '财务' }))
  fireEvent.change(screen.getByLabelText('解读重点'), { target: { value: '支出与积蓄' } })
  fireEvent.click(aiTab())
  expect(await screen.findByText('报酬和实际支出应分别核对。')).toBeVisible()
  expect(request).toHaveBeenCalledTimes(2)
  expect(readBody(request).messages[1].content).toContain('财务 / 支出与积蓄')
  fireEvent.click(screen.getByRole('tab', { name: '站内分析' }))
  fireEvent.click(screen.getByRole('radio', { name: '通用' }))
  fireEvent.click(aiTab())
  expect(screen.getByText('通用分析应先核对原问题。')).toBeVisible()
  expect(request).toHaveBeenCalledTimes(2)
})

it.each([['', '未提供'], ['安心', '安心'], ['害怕', '害怕']])('学校感染梦只传原文和所选感受 %s', (feeling, expected) => {
  const dream = '社会全部被感染了，只有我和我的好朋友逃过一劫。我们一路跟感染者躲避，最后把全校都解救了'
  expect(buildDreamAiContext({ dream, feeling })).toBe(`梦境原文：\n${dream}\n\n用户已选感受：\n${expected}`)
})

it('小六壬与龟壳摇卦最多两段，三项共用不追问规则', () => {
  for (const task of ['small', 'turtle', 'dream'] as const) {
    expect(() => validateAiInterpretation({ paragraphs: ['第一段', '第二段', '第三段'] }, task)).toThrow('格式')
    expect(() => validateAiInterpretation({ paragraphs: ['可以补充吗？'] }, task)).toThrow('格式')
  }
})

it('公开版无服务时直接提示，并保留复制入口', () => {
  vi.stubEnv('MODE', 'production')
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_AI_BASE_URL', '')
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<ResultReadingTabs task="small" context="原问题" copyPrompt="可复制的原问题"><p>排盘结果</p></ResultReadingTabs>)
  const copy = screen.getByRole('button', { name: '复制提示词' })
  expect(copy).toBeEnabled()
  fireEvent.click(aiTab())
  expect(screen.getByText('当前未连接 AI 服务')).toBeVisible()
  expect(screen.getAllByRole('button', { name: '复制提示词' })).toEqual([copy])
  expect(request).not.toHaveBeenCalled()
})

it('私人版始终用同源地址，公开版可使用显式配置的服务', () => {
  expect(aiInterpretationEndpoint('private', false, 'https://other.example')).toBe('/__local_ai/api/chat')
  expect(aiInterpretationEndpoint('production', false, 'https://other.example/')).toBe('https://other.example/api/chat')
})
