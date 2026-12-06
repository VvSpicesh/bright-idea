import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { loadRecords, saveDreamRecord } from '../features/history/storage'
import { exportRecordsJson, importRecordBackup } from '../features/history/backup'

const go = (name: string) => fireEvent.click(within(screen.getByRole('navigation', { name: '主要导航' })).getByRole('button', { name }))
const button = (name: string | RegExp) => screen.getByRole('button', { name })

const showAnalysis = () => fireEvent.click(screen.getByRole('tab', { name: '站内分析' }))
const copyButton = () => {
  expect(screen.getAllByRole('button', { name: /复制.*提示词/ })).toHaveLength(1)
  const copy = button('复制提示词')
  expect(screen.getByRole('tabpanel', { name: '站内分析' })).not.toContainElement(copy)
  fireEvent.click(screen.getByRole('tab', { name: 'AI 解读' }))
  expect(screen.getAllByRole('button', { name: /复制.*提示词/ })).toEqual([copy])
  expect(screen.getByRole('tabpanel', { name: 'AI 解读' })).not.toContainElement(copy)
  return copy
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})

it('字典支持关键词、同义词和缺项反馈，返回保留多段梦境和感受', () => {
  render(<App />)
  go('解梦')
  expect(screen.getByRole('tab', { name: '梦境分析', selected: true })).toBeInTheDocument()
  const dream = '第一段：我换了衣服。\n\n第二段：有人说我变丑了。'
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: dream } })
  fireEvent.click(button('困惑'))
  fireEvent.click(screen.getByRole('tab', { name: '意象查询' }))
  const search = screen.getByLabelText('搜索意象')
 fireEvent.change(search, { target: { value: '火星打印机' } })
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('未找到对应的周公解梦条文')
  expect(screen.getByRole('region', { name: '弗洛伊德 · 梦的解析' })).toHaveTextContent('未找到对应')
  fireEvent.click(screen.getByRole('tab', { name: '梦境分析' }))
  expect(screen.getByLabelText('梦境原文')).toHaveValue(dream)
  expect(button('困惑')).toHaveAttribute('aria-pressed', 'true')
})

it('主动保存后可刷新、筛选并还原梦境原文、感受与记录时间', () => {
  const app = render(<App />)
  go('解梦')
  const dream = '我去旅行。\n\n后来迷路了。'
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: dream } })
  fireEvent.click(button('安心'))
  fireEvent.click(button('解读梦境'))
  fireEvent.click(button('解读梦境'))
  expect(loadRecords().dreamRecords).toHaveLength(1)
  const [saved] = loadRecords().dreamRecords
  expect(saved.reading?.overall).toBeTruthy()
  expect(saved).toMatchObject({ dream, feeling: '安心', createdAt: expect.any(String) })
  expect(importRecordBackup(exportRecordsJson([], [], [saved])).dreamRecords).toEqual([saved])
  app.unmount()

  render(<App />)
  go('记录')
  fireEvent.click(button(/^筛选/))
  fireEvent.click(screen.getByRole('checkbox', { name: '小六壬' }))
  fireEvent.click(screen.getByRole('checkbox', { name: '龟壳摇卦' }))
  fireEvent.change(screen.getByLabelText('关键词'), { target: { value: '安心' } })
  fireEvent.click(screen.getByRole('button', { name: /我去旅行.*解梦/ }))
  expect(screen.getByText(dream, { normalizer: (text) => text })).toBeInTheDocument()
  expect(screen.getByText('安心')).toBeInTheDocument()
  expect(loadRecords().dreamRecords).toHaveLength(1)
  expect(document.querySelector('time')).toHaveAttribute('datetime', saved.createdAt)
  expect(copyButton()).toBeEnabled()
  showAnalysis()
  expect(screen.queryByRole('button', { name: '保存梦境' })).not.toBeInTheDocument()
})

it('同页依次提交命中、零命中、命中，提示词只使用本次提交的原文和感受', async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<App />)
    go('解梦')
    const input = () => screen.getByLabelText('梦境原文')

    const zero = '蓝色方块悬在天花板，闹钟倒着走。'
    const drafts = [
      ['我在站台换衣服。', '焦虑', '换衣服'],
      [zero, '困惑', undefined],
      ['我在陌生车站迷路了。', '害怕', '找不到路'],
    ] as const

    fireEvent.change(input(), { target: { value: '  \n ' } })
    fireEvent.click(button('解读梦境'))
    expect(screen.getByText('请输入梦境')).toBeVisible()
    for (const [index, [dream, feeling, match]] of drafts.entries()) {
      fireEvent.change(input(), { target: { value: dream } })
      if (index > 0) fireEvent.click(button(drafts[index - 1][1]))
      fireEvent.click(button(feeling))
      fireEvent.click(button('解读梦境'))
      const result = screen.getByRole('region', { name: '解读结果' })
      const dictionary = within(screen.getByRole('region', { name: '意象字典' }))
      expect(within(result).getByRole('heading', { name: '关键情节' })).toBeVisible()
      if (match) expect(within(dictionary.getByRole('list', { name: '本梦命中的词条' })).getByText(match)).toBeVisible()
      else {
        expect(screen.getByText('这段梦暂未匹配到词典意象')).toBeVisible()
        expect(dictionary.queryByRole('list', { name: '本梦命中的词条' })).not.toBeInTheDocument()
      }
      if (index > 0) expect(dictionary.queryByText('换衣服', { selector: 'h4' })).not.toBeInTheDocument()

      fireEvent.change(input(), { target: { value: '尚未提交的改动' } })
      const copy = copyButton()
      await act(async () => { fireEvent.click(copy) })
      const prompt = writeText.mock.lastCall?.[0]
      expect(prompt).toContain(dream)
      expect(prompt).toContain(feeling)
      expect(prompt).not.toContain('尚未提交的改动')
      expect(prompt).toContain('只有一个场面时，就围绕这个场面解读。')
      expect(prompt).not.toContain('本地词库命中')
      if (index > 0) expect(prompt).not.toContain(drafts[index - 1][0])
      showAnalysis()
    }
    expect(writeText).toHaveBeenCalledTimes(3)
  } finally {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('首次提交零命中的自定义梦境，剪贴板不可用时仍能手动复制本次提交', async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const writeText = vi.fn().mockRejectedValue(new Error('剪贴板不可用'))
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<App />)
    go('解梦')
    const dream = '蓝色方块悬在天花板。\n\n闹钟倒着走。'
    const input = () => screen.getByLabelText('梦境原文')
    fireEvent.change(input(), { target: { value: dream } })
    fireEvent.click(button('困惑'))
    expect(screen.queryByRole('heading', { name: '关键情节' })).not.toBeInTheDocument()

    fireEvent.click(button('解读梦境'))
    expect(screen.getByText('这段梦暂未匹配到词典意象')).toBeVisible()
    fireEvent.change(input(), { target: { value: '后来补写但未提交的内容。' } })
    const copy = copyButton()
    await act(async () => { fireEvent.click(copy) })

    expect(screen.getByText(/自动复制失败/)).toHaveAttribute('role', 'status')
    const fallback = (screen.getByLabelText('可手动复制的提示词') as HTMLTextAreaElement).value
    expect(fallback).toContain(dream)
    expect(fallback).toContain('用户已选感受：\n困惑')
    expect(fallback).not.toContain('本地词库命中')
    expect(fallback).not.toContain('后来补写但未提交')
    expect(writeText).toHaveBeenCalledWith(fallback)
  } finally {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('感染梦在页面生成三段正文，下一次提交替换全部分析', () => {
  render(<App />)
  go('解梦')
  const dream = '学校和社会都被感染了。我与好友逃脱，和他一起躲避并对抗感染者，最后救了全校。'
  const input = () => screen.getByLabelText('梦境原文')
  fireEvent.change(input(), { target: { value: dream } })
  fireEvent.click(button('解读梦境'))

  const result = screen.getByRole('region', { name: '解读结果' })
  const paragraph = (heading: string) => within(result).getByRole('heading', { name: heading }).nextElementSibling
  expect(paragraph('关键情节')).toHaveTextContent(/学校和社会都被感染了.*我与好友逃脱.*最后救了全校/)
  expect(paragraph('情节转折与可能的情绪')).toHaveTextContent(/我与好友逃脱.*最后救了全校.*从避险转向救人/)
  expect(paragraph('情节转折与可能的情绪')).toHaveTextContent('醒后的感受未提供')
  expect(paragraph('整体解读')).toHaveTextContent(/好友并肩、从避险到救人/)
  expect(screen.getByRole('list', { name: '本梦命中的词条' })).toBeVisible()
  expect(copyButton()).toBeEnabled()
  showAnalysis()

  fireEvent.change(input(), { target: { value: '我在车站错过末班车，后来坐上公交回家。' } })
  fireEvent.click(button('松了口气'))
  fireEvent.click(button('解读梦境'))

  expect(paragraph('关键情节')).toHaveTextContent(/错过末班车.*公交回家/)
  expect(paragraph('情节转折与可能的情绪')).toHaveTextContent(/错过末班车.*公交回家.*松了口气/)
  expect(paragraph('整体解读')).toHaveTextContent(/错过末班车.*公交回家.*受阻/)
  expect(result).not.toHaveTextContent(/感染|好友并肩|救了全校/)
})

it('没有可辨认情节时保留输入、提供备用提示词，并可补充后重试', () => {
  render(<App />)
  go('解梦')
  const input = () => screen.getByLabelText('梦境原文')
  fireEvent.change(input(), { target: { value: '……' } })
  fireEvent.click(button('解读梦境'))
  const result = screen.getByRole('region', { name: '解读结果' })
  expect(within(result).getByRole('alert')).toHaveTextContent(/无法生成整梦解读/)
  expect(input()).toHaveValue('……')
  expect(copyButton()).toBeEnabled()
  showAnalysis()
  fireEvent.change(input(), { target: { value: '我找不到路，最后走回家。' } })
  fireEvent.click(within(result).getByRole('button', { name: '重试解读' }))
  expect(within(result).queryByRole('alert')).not.toBeInTheDocument()
  expect(within(result).getByRole('heading', { name: '整体解读' }).nextElementSibling).toHaveTextContent(/找不到路.*走回家/)
})

it('感受支持多选、取消和互斥，新旧记录保留实际文字', () => {
  saveDreamRecord({ id: 'old', createdAt: '2026-12-04T00:00:00Z', dream: '旧梦：长廊。', feeling: '说不出的轻松，夹着一点失落。' })
  render(<App />)
  go('解梦')
  const group = screen.getByRole('group', { name: '醒来后的感受（选填）' })
  expect(within(group).queryAllByRole('button', { pressed: true })).toHaveLength(0)
  fireEvent.click(button('开心'))
  fireEvent.click(button('焦虑'))
  expect(within(group).getAllByRole('button', { pressed: true })).toHaveLength(2)
  fireEvent.click(button('开心'))
  expect(button('开心')).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(button('没什么感觉'))
  expect(button('焦虑')).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(button('安心'))
  expect(button('没什么感觉')).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(button('困惑'))
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: '窗外有一盏路灯。' } })
  fireEvent.click(button('解读梦境'))
  expect(screen.getByText(/醒后感受是你写下的「安心、困惑」/)).toBeVisible()
  expect(loadRecords().dreamRecords[0].feeling).toBe('安心、困惑')
  go('记录')
  fireEvent.click(screen.getByRole('button', { name: /旧梦/ }))
  expect(screen.getByText('说不出的轻松，夹着一点失落。')).toBeVisible()
})

it('本梦自动匹配全校、好朋友、逃过一劫和解救，下一梦清除命中', () => {
  render(<App />)
  go('解梦')
  const input = () => screen.getByLabelText('梦境原文')
  fireEvent.change(input(), { target: { value: '社会全部被感染了，只有我和我的好朋友逃过一劫。我们一路跟感染者躲避，最后把全校都解救了' } })
  fireEvent.click(button('解读梦境'))
  const list = screen.getByRole('list', { name: '本梦命中的词条' })
  for (const [name, term] of [['学校', '全校'], ['朋友', '好朋友'], ['躲避', '逃过一劫'], ['救人', '解救']]) {
    expect(within(list).getAllByText(name, { selector: 'h4 span' })).toHaveLength(1)
    expect(within(list).getByText(`原文：${term}`)).toBeVisible()
  }
  expect(within(list).getAllByRole('listitem')).toHaveLength(4)
  const link = within(screen.getByRole('region', { name: '解读结果' })).getAllByRole('button', { name: '好朋友' })[0]
  expect(link.tagName).toBe('BUTTON')
  fireEvent.click(link)
  const target = within(list).getByText('朋友').closest('li')
  expect(target).toHaveFocus()
  expect(target).toHaveClass('dream-image-highlight')
  fireEvent.click(screen.getByRole('tab', { name: '意象查询' }))
  fireEvent.change(screen.getByPlaceholderText('输入意象关键词'), { target: { value: '救援' } })
  expect(screen.queryByRole('heading', { name: '站内释义' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: '梦境分析' }))
  expect(screen.getByRole('list', { name: '本梦命中的词条' })).toBeVisible()
  fireEvent.change(input(), { target: { value: '蓝色方块悬在天花板。' } })
  fireEvent.click(button('解读梦境'))
  expect(screen.queryByRole('list', { name: '本梦命中的词条' })).not.toBeInTheDocument()
  expect(screen.getByText('这段梦暂未匹配到词典意象')).toBeVisible()
  expect(screen.queryByRole('list', { name: '手动搜索的词条' })).not.toBeInTheDocument()
})

it('提交后增减感受立即更新解读和提示词，并原地更新记录', async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<App />)
    go('解梦')
    const input = screen.getByLabelText('梦境原文')
    expect(input).toHaveAttribute('rows', '6')
    fireEvent.change(input, { target: { value: '我在学校换衣服。' } })
    fireEvent.click(button('解读梦境'))
    expect(input).toHaveAttribute('rows', '1')
    expect(input.closest('form')).not.toContainElement(screen.getByRole('region', { name: '解读结果' }))
    const [original] = loadRecords().dreamRecords
    fireEvent.change(input, { target: { value: '未提交的新梦。' } })
    fireEvent.click(button('安心'))
    fireEvent.click(button('焦虑'))
    expect(screen.getByText(/醒后感受是你写下的「安心、焦虑」/)).toBeVisible()
    const copy = copyButton()
    await act(async () => { fireEvent.click(copy) })
    expect(writeText.mock.lastCall?.[0]).toContain('安心、焦虑')
    expect(writeText.mock.lastCall?.[0]).toContain(original.dream)
    expect(writeText.mock.lastCall?.[0]).not.toContain('未提交的新梦')
    showAnalysis()
    fireEvent.click(button('安心'))
    fireEvent.click(button('焦虑'))
    expect(screen.getByText(/醒后的感受未提供/)).toBeVisible()
    expect(loadRecords().dreamRecords).toEqual([expect.objectContaining({ id: original.id, dream: original.dream, feeling: '' })])
  } finally {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('列表可直接编辑与删除，详情取消时停留，确认后返回原筛选位置', () => {
  saveDreamRecord({ id: 'one', createdAt: '2026-12-04T00:00:00Z', dream: '长廊梦甲。', feeling: '' })
  saveDreamRecord({ id: 'two', createdAt: '2026-12-04T01:00:00Z', dream: '长廊梦乙。', feeling: '' })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    .mockReturnValueOnce(false).mockReturnValueOnce(true)
  try {
    const { container } = render(<App />)
    go('记录')
    fireEvent.click(button(/^筛选/))
    fireEvent.change(screen.getByLabelText('关键词'), { target: { value: '长廊' } })
    const first = within(screen.getByRole('button', { name: /长廊梦甲/ }).closest('.record-row') as HTMLElement)
    container.querySelector('.record-list')!.scrollTop = 30
    fireEvent.click(first.getByRole('button', { name: '删除' }))
    expect(loadRecords().dreamRecords).toHaveLength(2)
    fireEvent.click(first.getByRole('button', { name: '删除' }))
    expect(loadRecords().dreamRecords.map(({ id }) => id)).toEqual(['two'])
    expect(container.querySelector('.record-list')?.scrollTop).toBe(30)
    const second = within(screen.getByRole('button', { name: /长廊梦乙/ }).closest('.record-row') as HTMLElement)
    fireEvent.click(second.getByRole('button', { name: '编辑' }))
    fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: '长廊梦乙已修改。' } })
    fireEvent.click(button('解读梦境'))
    expect(loadRecords().dreamRecords).toEqual([expect.objectContaining({ id: 'two', dream: '长廊梦乙已修改。' })])
    fireEvent.click(button('删除'))
    expect(button('返回列表')).toBeVisible()
    const body = screen.getByRole('region', { name: '记录详情正文' })
    expect(body).not.toContainElement(button('返回列表'))
    expect(body).not.toContainElement(button('删除'))
    expect(screen.queryByRole('tab', { name: '意象查询' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('搜索意象')).not.toBeInTheDocument()
    fireEvent.click(button('删除'))
    expect(screen.getByLabelText('关键词')).toHaveValue('长廊')
    expect(loadRecords().dreamRecords).toHaveLength(0)
  } finally {
    confirm.mockRestore()
  }
})

it('查询和本梦词条共用已核对的传统来源，站内释义先于链接', () => {
  render(<App />)
  go('解梦')
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: '突然发大水。' } })
  fireEvent.click(button('解读梦境'))
  expect(within(screen.getByRole('list', { name: '本梦命中的词条' })).getByRole('link', { name: '查看相关章节' })).toBeVisible()
})

it('独立查询离线显示简繁古籍命中，单字按意象关键词查找', () => {
  render(<App />)
  go('解梦')
  fireEvent.click(screen.getByRole('tab', { name: '意象查询' }))
  const input = screen.getByLabelText('搜索意象')
  for (const [term, excerpt, chapter] of [
    ['马', '马舞庭前凶事散', '牛马猪羊六畜'],
    ['馬', '马舞庭前凶事散', '牛马猪羊六畜'],
    ['牛', '黄牛来家主富贵', '牛马猪羊六畜'],
    ['船', '船飞行主大富贵', '船车游行物件'],
    ['鞋', '得靴鞋主奴婢吉', '冠带衣服鞋袜'],
  ]) {
    fireEvent.change(input, { target: { value: term } })
    const tradition = within(screen.getByRole('region', { name: '周公解梦' }))
    expect(tradition.getByText(excerpt)).toBeVisible()
    expect(tradition.getByText(excerpt).closest('li')).toHaveTextContent(chapter)
    expect(screen.queryByText('未找到匹配的意象。')).not.toBeInTheDocument()
  }
  fireEvent.change(input, { target: { value: '马' } })
  for (const entry of within(screen.getByRole('region', { name: '周公解梦' })).getAllByRole('listitem')) {
    expect(entry.querySelector('p')?.textContent?.replaceAll('马上', '')).toContain('马')
  }
  fireEvent.change(input, { target: { value: '發大水' } })
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('大水澄清')
  expect(screen.getByRole('region', { name: '周公解梦' })).toBeVisible()
  fireEvent.change(input, { target: { value: '蛇吐芯' } })
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('龙蛇禽兽等类')
  fireEvent.change(input, { target: { value: '火星打印机' } })
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('未找到对应的周公解梦条文')
  expect(screen.getByRole('region', { name: '弗洛伊德 · 梦的解析' })).toHaveTextContent('未找到对应')
})

it('同一查询并列三个来源，只在有据时显示弗洛伊德资料与出处', () => {
  render(<App />)
  go('解梦')
  fireEvent.click(screen.getByRole('tab', { name: '意象查询' }))
  const search = screen.getByLabelText('搜索意象')
  fireEvent.change(search, { target: { value: '掉牙' } })
  expect(screen.queryByRole('heading', { name: '站内释义' })).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('齿自落')
  expect(within(screen.getByRole('region', { name: '弗洛伊德 · 梦的解析' })).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/gutenberg\.org.*#Page_235$/))
  fireEvent.change(search, { target: { value: '凝缩' } })
  expect(screen.getByRole('region', { name: '弗洛伊德 · 梦的解析' })).toHaveTextContent('第六章（a）凝缩工作')
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('未找到对应的周公解梦条文')
  expect(screen.queryByRole('heading', { name: '站内释义' })).not.toBeInTheDocument()
  fireEvent.change(search, { target: { value: '马' } })
  expect(screen.getByRole('region', { name: '周公解梦' })).toBeVisible()
  expect(screen.getByRole('region', { name: '弗洛伊德 · 梦的解析' })).toHaveTextContent('未找到对应')
  fireEvent.change(search, { target: { value: '火星打印机' } })
  expect(screen.getByRole('region', { name: '周公解梦' })).toHaveTextContent('未找到对应的周公解梦条文')
  expect(screen.getByRole('region', { name: '弗洛伊德 · 梦的解析' })).toHaveTextContent('未找到对应')
})

it('从当前梦境和感受生成联想问题，与书中案例分开', () => {
  render(<App />)
  go('解梦')
  fireEvent.change(screen.getByLabelText('梦境原文'), { target: { value: '我在学校考试。最后铃声响了。' } })
  fireEvent.click(button('焦虑'))
  fireEvent.click(button('解读梦境'))
  const reflection = screen.getByText('弗洛伊德视角').closest('details')!
  expect(reflection.open).toBe(false)
  expect(reflection).toHaveTextContent('站内联想提示')
  expect(reflection).toHaveTextContent('我在学校考试')
  expect(reflection).toHaveTextContent('最后铃声响了')
  expect(reflection).toHaveTextContent('焦虑')
})

it('手机表单首次成功后收起，修改感受保持展开，失败保留原文', () => {
  const { container } = render(<App />)
  go('解梦')
  const fold = container.querySelector<HTMLButtonElement>('.mobile-fold-toggle')!
  expect(fold).toHaveAttribute('aria-expanded', 'true')
  const input = screen.getByLabelText('梦境原文')
  fireEvent.change(input, { target: { value: '我在学校读书。' } })
  fireEvent.click(button('解读梦境'))
  expect(fold).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(fold)
  fireEvent.click(button('安心'))
  expect(fold).toHaveAttribute('aria-expanded', 'true')
  expect(fold).toHaveTextContent('安心')
  expect(loadRecords().dreamRecords).toHaveLength(1)
  fireEvent.change(input, { target: { value: '……' } })
  fireEvent.click(button('解读梦境'))
  expect(fold).toHaveAttribute('aria-expanded', 'true')
  expect(input).toHaveValue('……')
  expect(loadRecords().dreamRecords).toHaveLength(1)
})

it('记录折叠保留筛选值、列表位置及详情返回后的展开状态', () => {
  saveDreamRecord({ id: 'fold', createdAt: '2026-12-04T00:00:00Z', dream: '梦见长廊。', feeling: '' })
  const { container } = render(<App />)
  go('记录')
  const fold = () => screen.getByRole('button', { name: /^筛选/ })
  expect(fold()).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(fold())
  fireEvent.change(screen.getByLabelText('关键词'), { target: { value: '长廊' } })
  const list = container.querySelector('.record-list')!
  list.scrollTop = 23
  fireEvent.click(fold())
  expect(fold()).toHaveTextContent('关键词：长廊')
  expect(list.scrollTop).toBe(23)
  fireEvent.click(fold())
  fireEvent.click(screen.getByRole('button', { name: /梦见长廊/ }))
  fireEvent.click(button('返回列表'))
  expect(fold()).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByLabelText('关键词')).toHaveValue('长廊')
  expect(container.querySelector('.record-list')?.scrollTop).toBe(23)
})

it.each([1180, 390])('宽度 %i 的记录页共用默认收起的筛选，备份与列表排在筛选后', (width) => {
  vi.stubGlobal('innerWidth', width)
  try {
    saveDreamRecord({ id: 'layout', createdAt: '2026-12-04T00:00:00Z', dream: '第一条记录。', feeling: '' })
    render(<App />)
    go('记录')
    const fold = button(/^筛选/)
    const fields = document.getElementById(fold.getAttribute('aria-controls')!)!
    const row = button(/第一条记录/)
    const list = row.closest('.record-list')!
    const backups = button('导出全部').closest<HTMLElement>('.record-actions-bar')!
    expect(fold).toBeVisible()
    expect(fold).toHaveTextContent('全部记录')
    expect(fold).toHaveAttribute('aria-expanded', 'false')
    expect(fields).not.toBeVisible()
    expect(screen.queryByRole('group', { name: '复盘状态' })).not.toBeInTheDocument()
    expect(row).toBeVisible()
    expect(backups).toBeVisible()

    fireEvent.click(fold)
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    expect(fields).toBeVisible()
    const types = within(screen.getByRole('group', { name: '记录类型' }))
    for (const type of ['小六壬', '龟壳摇卦', '解梦']) expect(types.getByRole('checkbox', { name: type })).toBeChecked()
    const lastFilter = screen.getByRole('group', { name: '复盘状态' })
    expect(lastFilter).toBeVisible()
    expect(fields).toContainElement(lastFilter)
    expect(fields.nextElementSibling).toBe(backups)
    const header = fold.closest<HTMLElement>('.record-list-header')!
    expect(header).toContainElement(backups)
    expect(header.nextElementSibling).toBe(list)
    expect(list).not.toContainElement(fold)
    expect(list).not.toContainElement(backups)
    const importInput = screen.getByLabelText('选择记录备份文件')
    const openFilePicker = vi.spyOn(importInput, 'click').mockImplementation(() => {})
    fireEvent.click(button('导入备份'))
    expect(openFilePicker).toHaveBeenCalledOnce()
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    openFilePicker.mockRestore()

    fireEvent.click(fold)
    expect(fields).not.toBeVisible()
    expect(row).toBeVisible()
    fireEvent.click(row)
    fireEvent.click(button('返回列表'))
    expect(button(/^筛选/)).toHaveAttribute('aria-expanded', 'false')
    expect(button(/第一条记录/)).toBeVisible()
  } finally {
    vi.unstubAllGlobals()
  }
})
