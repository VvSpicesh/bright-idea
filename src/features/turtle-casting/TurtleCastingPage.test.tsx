import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TurtleCastingPage } from './TurtleCastingPage'
import { SixLinesGuide } from './SixLinesGuide'
import { positions } from './casting'

const button = (name: string) => screen.getByRole('button', { name })
function mode(value: string) {
  const auto = value === 'auto' || value === 'rapid'
  const rapid = value === 'rapid' || value === 'rapid-manual'
  fireEvent.click(screen.getByRole('tab', { name: auto ? '自动摇卦' : '手动录入' }))
  fireEvent.click(screen.getByRole('radio', { name: rapid ? '六枚速起' : '三枚逐爻' }))
}
function selectLine(position: string, value: string) {
  fireEvent.click(within(screen.getByRole('group', { name: position })).getByRole('button', { name: value }))
}

function manualLineMode(name: '按爻值录入' | '按铜钱面录入') {
  fireEvent.click(screen.getByRole('radio', { name }))
}

function coinSide(position: string, coin: number, side: '字' | '背') {
  const line = within(screen.getByRole('group', { name: position }))
  return within(line.getByRole('group', { name: `第 ${coin} 枚` })).getByRole('button', { name: side })
}

const values = [6, 7, 8, 7, 8, 9]
const tosses = [[1, 1, 1], [0, 1, 1], [0, 0, 1], [0, 1, 1], [0, 0, 1], [0, 0, 0]]

function endRoll(coin: Element) {
  const event = new Event('animationend', { bubbles: true })
  Object.defineProperty(event, 'animationName', { value: 'turtle-roll' })
  fireEvent(coin, event)
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('龟壳摇卦交互', () => {
  it.each(['auto', 'rapid', 'coins', 'rapid-manual'])('%s 的排卦与重置操作始终位于录入区外', (entry) => {
    render(<TurtleCastingPage onGuide={() => {}} />)
    mode(entry)
    const panel = screen.getByRole('tabpanel')
    const submit = button(entry === 'coins' ? '查看排盘' : '排卦')
    const reset = button(entry === 'rapid' || entry === 'rapid-manual' ? '重新起卦' : '重置六爻')
    expect(panel).not.toContainElement(submit)
    expect(panel).not.toContainElement(reset)
    expect(submit.parentElement).toBe(reset.parentElement)
    expect(screen.getByLabelText('所问事项').closest('.turtle-fields')).toContainElement(screen.getByLabelText(/起卦时间/))
  })

  it('每次查看结果都重新展开本卦、实际动爻和变卦说明', async () => {
    render(<TurtleCastingPage onGuide={() => {}} />)
    mode('coins')
    for (const position of positions) selectLine(position, position === '初爻' ? '9' : position === '三爻' ? '6' : '8')
    fireEvent.click(button('查看排盘'))
    const body = await screen.findByRole('region', { name: '解读正文' })
    expect(body.querySelectorAll('details')).toHaveLength(4)
    expect(body.querySelectorAll('details[open]')).toHaveLength(4)
    const summary = within(body).getByText('地雷复逐句白话与卦象')
    fireEvent.click(summary)
    expect(summary.closest('details')).not.toHaveAttribute('open')

    fireEvent.click(button('返回起卦'))
    fireEvent.click(button('查看排盘'))
    const next = await screen.findByRole('region', { name: '解读正文' })
    expect(next.querySelectorAll('details[open]')).toHaveLength(4)
  })

  it.each([['auto', 3], ['rapid', 6]] as const)('%s keeps the shell, landing group, and controls in place after a shake', (entry, coinCount) => {
    const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
    mode(entry)
    const stage = container.querySelector('.turtle-stage-group')
    const controls = container.querySelector('.turtle-actions')
    const lines = within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem')
    expect(stage).toContainElement(container.querySelector('.turtle-shell'))
    expect(stage?.querySelectorAll('.turtle-slot')).toHaveLength(coinCount)
    expect(lines[5]).toHaveTextContent('初爻')

    fireEvent.click(button(entry === 'rapid' ? '摇六枚铜钱' : '摇初爻'))
    expect(container.querySelector('.turtle-stage-group')).toBe(stage)
    expect(container.querySelector('.turtle-actions')).toBe(controls)
    expect(stage?.querySelectorAll('.turtle-landed .turtle-coin')).toHaveLength(coinCount)
    expect(controls).toContainElement(button('排卦'))
    expect(controls).toContainElement(button(entry === 'rapid' ? '重新起卦' : '重置六爻'))
  })

  it('六次自动摇卦与手填同一组爻值产生相同排盘，跳过动画保留同一结果', () => {
    vi.useFakeTimers()
    const random = vi.spyOn(crypto, 'getRandomValues')
    for (const toss of tosses) random.mockReturnValueOnce(Uint8Array.from(toss))
    render(<TurtleCastingPage onGuide={() => {}} />)
    expect(button('排卦')).toBeDisabled()
    positions.forEach((_, index) => {
      const shake = button(index === 0 ? '摇初爻' : '摇下一爻')
      fireEvent.click(shake, { detail: 1 })
      fireEvent.click(shake, { detail: 2 })
      expect(random).toHaveBeenCalledTimes(index + 1)
      if (index % 2) act(() => vi.runOnlyPendingTimers())
      else fireEvent.click(button('跳过动画'))
    })
    const rows = within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem').reverse()
    rows.forEach((row, index) => {
      expect(row).toHaveTextContent(positions[index])
      expect(row).toHaveTextContent(String(values[index]))
    })
    fireEvent.click(button('排卦'))
    expect(screen.getByRole('heading', { name: '本卦 火水未济' })).toBeInTheDocument()
    const autoChart = screen.getByRole('table').textContent
    expect(screen.queryByRole('list', { name: '六爻进度' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '落定铜钱' })).not.toBeInTheDocument()
    fireEvent.click(button('返回起卦'))
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).getAllByText('背面')).toHaveLength(3)
    mode('coins')
    manualLineMode('按铜钱面录入')
    positions.forEach((position, index) => {
      tosses[index].forEach((side, coin) => fireEvent.click(coinSide(position, coin + 1, side ? '字' : '背')))
      expect(within(screen.getByRole('group', { name: position })).getByText(String(values[index]))).toBeInTheDocument()
    })
    fireEvent.click(button('查看排盘'))
    expect(screen.getByRole('table').textContent).toBe(autoChart)
    expect(screen.queryByRole('radio', { name: '按铜钱面录入' })).not.toBeInTheDocument()
    fireEvent.click(button('返回起卦'))
    expect(coinSide('初爻', 1, '字')).toHaveAttribute('aria-pressed', 'true')
    manualLineMode('按爻值录入')
    positions.forEach((position, index) => selectLine(position, String(values[index])))
    fireEvent.click(button('查看排盘'))
    expect(screen.getByRole('table').textContent).toBe(autoChart)
    fireEvent.click(button('返回起卦'))
    expect(within(screen.getByRole('group', { name: '上爻' })).getByRole('button', { name: '9', pressed: true })).toBeInTheDocument()
    selectLine('初爻', '8')
    expect(within(screen.getByRole('group', { name: '初爻' })).getByRole('button', { name: '8', pressed: true })).toBeInTheDocument()
    fireEvent.click(button('查看排盘'))
    expect(screen.getByRole('table').textContent).not.toBe(autoChart)
    fireEvent.click(button('重新起卦'))
    expect(button('查看排盘')).toBeDisabled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('保持六行和摇卦按钮，铜钱仅在下一次摇卦开始或重置时清除', () => {
    vi.useFakeTimers()
    const random = vi.spyOn(crypto, 'getRandomValues')
    for (const toss of tosses) random.mockReturnValueOnce(Uint8Array.from(toss))
    render(<TurtleCastingPage onGuide={() => {}} />)
    const coins = within(screen.getByRole('group', { name: '落定铜钱' }))
    const rows = within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem').reverse()
    expect(rows).toHaveLength(6)
    expect([...rows].reverse().map((row) => row.querySelector('strong')?.textContent)).toEqual(['上爻', '五爻', '四爻', '三爻', '二爻', '初爻'])
    expect(rows.every((row) => row.textContent?.includes('待摇'))).toBe(true)

    const shakeControl = button('摇初爻')
    fireEvent.click(shakeControl)
    expect(button('跳过动画')).toBeVisible()
    act(() => vi.runOnlyPendingTimers())
    expect(coins.getAllByText('字面')).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('6 · 动')
    expect(within(rows[0]).getByRole('img', { name: '阴' })).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('待摇')
    expect(screen.queryByRole('button', { name: '跳过动画' })).not.toBeInTheDocument()

    expect(button('摇下一爻')).toBe(shakeControl)
    fireEvent.click(shakeControl)
    expect(coins.getAllByText('字面')).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('6 · 动')
    fireEvent.click(button('跳过动画'))
    act(() => vi.runOnlyPendingTimers())
    expect(coins.getAllByText('字面')).toHaveLength(2)
    expect(coins.getAllByText('背面')).toHaveLength(1)
    expect(rows[1]).toHaveTextContent('7 · 静')
    expect(within(rows[1]).getByRole('img', { name: '阳' })).toBeInTheDocument()

    for (let row = 2; row < 6; row++) {
      fireEvent.click(shakeControl)
      fireEvent.click(button('跳过动画'))
    }
    expect(button('六爻已摇完')).toBe(shakeControl)
    expect(shakeControl).toBeDisabled()
    fireEvent.click(button('排卦'))
    expect(screen.queryByRole('group', { name: '落定铜钱' })).not.toBeInTheDocument()
    fireEvent.click(button('返回起卦'))
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).getAllByText('背面')).toHaveLength(3)
    expect(within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem')[0]).toHaveTextContent('9 · 动')
    fireEvent.click(button('重置六爻'))
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).queryByText('背面')).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem').every((row) => row.textContent?.includes('待摇'))).toBe(true)
  })

  it('动画未结束且兜底计时未推进时，六次点击各提交一爻并立即解锁', () => {
    vi.useFakeTimers()
    const random = vi.spyOn(crypto, 'getRandomValues')
    for (const toss of tosses) random.mockReturnValueOnce(Uint8Array.from(toss))
    const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
    const rows = within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem').reverse()
    const landed = within(screen.getByRole('group', { name: '落定铜钱' }))

    for (const [index, toss] of tosses.entries()) {
      fireEvent.click(button(index === 0 ? '摇初爻' : '摇下一爻'))
      expect(container.querySelector('.turtle-rolling')).toBeInTheDocument()
      expect(rows[index]).toHaveTextContent(String(values[index]))
      expect(landed.getAllByText(/^(字面|背面)$/).map((coin) => coin.textContent?.endsWith('字面') ? 1 : 0)).toEqual(toss)
      if (index < 5) expect(button('摇下一爻')).toBeEnabled()
      else expect(button('六爻已摇完')).toBeDisabled()
    }

    expect(button('排卦')).toBeEnabled()
    expect(rows[5]).toHaveTextContent('上爻9 · 动')
    expect(screen.getByRole('status', { name: '即时卦象' })).toHaveTextContent('本卦 火水未济变卦 雷泽归妹')
    act(() => vi.runOnlyPendingTimers())
    expect(landed.getAllByText('背面')).toHaveLength(3)
  })

  it('跳过及迟到的装饰动画回调不重复填写，也不影响正在显示的新一爻', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const random = vi.spyOn(crypto, 'getRandomValues')
    random.mockReturnValueOnce(Uint8Array.of(1, 1, 1)).mockReturnValueOnce(Uint8Array.of(0, 0, 0))
    const timeout = vi.spyOn(window, 'setTimeout')
    const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
    fireEvent.click(button('摇初爻'))
    const staleCoin = container.querySelector('.turtle-rolling .turtle-coin:last-child')!
    const staleTimer = timeout.mock.lastCall?.[0] as () => void
    fireEvent.click(button('跳过动画'))
    fireEvent.click(button('摇下一爻'))
    endRoll(staleCoin)
    act(staleTimer)
    const rows = within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem').reverse()
    expect(rows[0]).toHaveTextContent('6 · 动')
    expect(rows[1]).toHaveTextContent('9 · 动')
    expect(rows[2]).toHaveTextContent('待摇')
    expect(button('摇下一爻')).toBeEnabled()
    expect(container.querySelector('.turtle-rolling')).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('减少动态效果'))
    expect(container.querySelector('.turtle-rolling')).not.toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).getAllByText('背面')).toHaveLength(3)
  })

  it.each(['动画落定', '跳过动画'])('六枚速起经%s一次填满六爻并保留编号铜钱', (finish) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const random = vi.spyOn(crypto, 'getRandomValues').mockReturnValue(Uint8Array.of(0, 1, 1, 1, 1, 1))
    const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
    mode('rapid')
    fireEvent.click(button('摇六枚铜钱'))
    expect(random).toHaveBeenCalledTimes(1)
    expect(random.mock.calls[0][0]).toHaveLength(6)
    expect(button('排卦')).toBeEnabled()
    expect(screen.getByRole('status', { name: '即时卦象' })).toHaveTextContent('本卦 地雷复')
    if (finish === '跳过动画') fireEvent.click(button('跳过动画'))
    else {
      // The third coin's synchronized endpoint is sufficient, even if the sixth event is missing.
      endRoll(container.querySelector('.turtle-rolling .turtle-coin:nth-child(3)')!)
    }
    const rows = within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual(['上爻', '五爻', '四爻', '三爻', '二爻', '初爻'])
    expect(rows.map((row) => within(row).getByRole('img').getAttribute('aria-label'))).toEqual(['阴', '阴', '阴', '阴', '阴', '阳'])
    expect(vi.getTimerCount()).toBe(0)
    const landed = within(screen.getByRole('group', { name: '落定铜钱' }))
    expect(landed.getByText('1 背面')).toBeInTheDocument()
    expect(landed.getByText('6 字面')).toBeInTheDocument()
    fireEvent.click(button('排卦'))
    expect(screen.getByRole('heading', { name: '本卦 地雷复' })).toBeInTheDocument()
    expect(screen.getByText('第 24 卦 · 上卦 坤 · 下卦 震')).toBeInTheDocument()
    expect(screen.getByText('此法不取动爻')).toBeInTheDocument()
    expect(screen.queryByText('无动爻')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '落定铜钱' })).not.toBeInTheDocument()
    fireEvent.click(button('返回起卦'))
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).getByText('1 背面')).toBeInTheDocument()
    fireEvent.click(button('排卦'))
    fireEvent.click(button('重新起卦'))
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).queryByText('1 背面')).not.toBeInTheDocument()
    expect(button('摇六枚铜钱')).toBeEnabled()
  })

  it.each(['动画落定', '跳过动画', '减少动态效果'])('六枚经%s立即显示卦图和卦名，无需排卦或推进计时', (finish) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.spyOn(crypto, 'getRandomValues').mockReturnValue(Uint8Array.of(0, 1, 1, 1, 1, 1))
    const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
    mode('rapid')
    if (finish === '减少动态效果') fireEvent.click(screen.getByLabelText('减少动态效果'))
    fireEvent.click(button('摇六枚铜钱'))
    if (finish === '跳过动画') fireEvent.click(button('跳过动画'))
    if (finish === '动画落定') endRoll(container.querySelector('.turtle-rolling .turtle-coin:nth-child(3)')!)
    expect(screen.getByRole('status', { name: '即时卦象' })).toHaveTextContent('本卦 地雷复')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('img').map((line) => line.getAttribute('aria-label'))).toEqual(['阴', '阴', '阴', '阴', '阴', '阳'])
    expect(within(screen.getByRole('group', { name: '落定铜钱' })).getByText('1 背面')).toBeInTheDocument()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['', '?turtleTiming=1'])('同一次原生动画事件内同步提交币面和卦象（%s）', (query) => {
    const previousUrl = window.location.pathname + window.location.search + window.location.hash
    window.history.replaceState(null, '', window.location.pathname + query)
    vi.spyOn(crypto, 'getRandomValues').mockReturnValue(Uint8Array.of(0, 1, 1, 1, 1, 1))
    const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
    mode('rapid')
    fireEvent.click(button('摇六枚铜钱'))
    const observed = vi.fn(() => ({
      coins: container.querySelectorAll('.turtle-landed .turtle-coin').length,
      lines: container.querySelectorAll('.turtle-progress .turtle-yao').length,
      chart: container.querySelector('.turtle-immediate')?.textContent,
    }))
    document.addEventListener('animationend', observed, { once: true })
    try {
      endRoll(container.querySelector('.turtle-rolling .turtle-coin:nth-child(3)')!)
      expect(observed).toHaveReturnedWith({ coins: 6, lines: 6, chart: '本卦 地雷复' })
      expect(screen.queryByText('龟壳摇卦计时')).not.toBeInTheDocument()
    } finally {
      document.removeEventListener('animationend', observed)
      window.history.replaceState(null, '', previousUrl)
    }
  })

  it('普通地址记录三枚初爻的点击、挂载、落定与提交，无需计时参数', () => {
    const mark = vi.fn()
    const original = Object.getOwnPropertyDescriptor(performance, 'mark')
    Object.defineProperty(performance, 'mark', { configurable: true, value: mark })
    try {
      const { container } = render(<TurtleCastingPage onGuide={() => {}} />)
      fireEvent.click(button('摇初爻'))
      endRoll(container.querySelector('.turtle-rolling .turtle-coin:last-child')!)
      expect(within(screen.getByRole('list', { name: '六爻进度' })).getAllByRole('img')).toHaveLength(1)
      expect(mark.mock.calls.map(([label]) => label)).toEqual([
        expect.stringMatching(/^turtle auto #1 · 点击处理/),
        'turtle auto #1 · 卦象预览计算开始',
        'turtle auto #1 · 卦象预览计算结束',
        'turtle auto #1 · 动画 DOM 已挂载',
        'turtle auto #1 · 落定币面与爻线 DOM 已更新',
        'turtle auto #1 · 装饰动画结束',
      ])
      expect(screen.queryByText('龟壳摇卦计时')).not.toBeInTheDocument()
    } finally {
      if (original) Object.defineProperty(performance, 'mark', original)
      else Reflect.deleteProperty(performance, 'mark')
    }
  })

  it('四种入口保留独立的未完成进度，六枚手填完整后才可排卦', () => {
    vi.useFakeTimers()
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => array)
    render(<TurtleCastingPage onGuide={() => {}} />)
    expect(screen.getByRole('tab', { name: '自动摇卦', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '三枚逐爻' })).toBeChecked()
    fireEvent.click(button('摇初爻'))
    fireEvent.click(button('跳过动画'))
    mode('coins')
    manualLineMode('按铜钱面录入')
    fireEvent.click(coinSide('初爻', 1, '字'))
    mode('rapid-manual')
    fireEvent.change(screen.getByLabelText('第 1 枚'), { target: { value: 'back' } })
    expect(button('排卦')).toBeDisabled()
    mode('rapid')
    fireEvent.click(button('摇六枚铜钱'))
    fireEvent.click(button('跳过动画'))
    expect(button('排卦')).toBeEnabled()
    mode('auto')
    expect(button('摇下一爻')).toBeEnabled()
    expect(button('排卦')).toBeDisabled()
    mode('coins')
    expect(coinSide('初爻', 1, '字')).toHaveAttribute('aria-pressed', 'true')
    mode('rapid-manual')
    expect(screen.getByLabelText('第 1 枚')).toHaveValue('back')
    expect(screen.getByLabelText('第 2 枚')).toHaveValue('')
    for (let coin = 2; coin <= 5; coin++) {
      fireEvent.change(screen.getByLabelText(`第 ${coin} 枚`), { target: { value: 'front' } })
    }
    expect(button('排卦')).toBeDisabled()
    fireEvent.change(screen.getByLabelText('第 6 枚'), { target: { value: 'front' } })
    expect(button('排卦')).toBeEnabled()
  })

  it('自动与手动六枚录入同样的币面，得到同一本卦和六爻图', () => {
    vi.useFakeTimers()
    vi.spyOn(crypto, 'getRandomValues').mockReturnValue(Uint8Array.of(0, 1, 1, 1, 1, 1))
    render(<TurtleCastingPage onGuide={() => {}} />)
    mode('rapid')
    fireEvent.click(button('摇六枚铜钱'))
    fireEvent.click(button('跳过动画'))
    fireEvent.click(button('排卦'))
    expect(screen.getByRole('heading', { name: '本卦 地雷复' })).toBeInTheDocument()
    const autoLines = within(screen.getByRole('table')).getAllByRole('img').map((line) => line.getAttribute('aria-label'))
    fireEvent.click(button('返回起卦'))
    mode('rapid-manual')
    for (let coin = 1; coin <= 6; coin++) {
      fireEvent.change(screen.getByLabelText(`第 ${coin} 枚`), { target: { value: coin === 1 ? 'back' : 'front' } })
    }
    fireEvent.click(button('排卦'))
    expect(screen.getByRole('heading', { name: '本卦 地雷复' })).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getAllByRole('img').map((line) => line.getAttribute('aria-label'))).toEqual(autoLines)
    expect(screen.getByText('此法不取动爻')).toBeInTheDocument()
    expect(screen.queryByText(/变卦/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('第 1 枚')).not.toBeInTheDocument()
    fireEvent.click(button('返回起卦'))
    expect(screen.getByLabelText('第 1 枚')).toHaveValue('back')
    expect(screen.getByLabelText('第 6 枚')).toHaveValue('front')
    expect(button('排卦')).toBeEnabled()
  })

  it('全局切换保留两种草稿，币面实时换算，填齐后一次查看排盘', () => {
    render(<TurtleCastingPage onGuide={() => {}} />)
    mode('coins')
    expect(screen.getByRole('radio', { name: '按爻值录入' })).toBeChecked()
    expect(screen.getAllByRole('group').filter((group) => positions.some((position) => group.getAttribute('aria-label') === position)).map((group) => group.getAttribute('aria-label'))).toEqual([...positions])
    selectLine('二爻', '7')
    manualLineMode('按铜钱面录入')
    for (const coin of [1, 2, 3]) expect(screen.getAllByText(`第 ${coin} 枚`)).toHaveLength(1)
    expect(coinSide('二爻', 1, '字')).toHaveAttribute('aria-pressed', 'false')
    expect(coinSide('二爻', 1, '背')).toHaveAttribute('aria-pressed', 'false')
    for (const coin of [1, 2, 3]) fireEvent.click(coinSide('初爻', coin, '字'))
    expect(within(screen.getByRole('group', { name: '初爻' })).getByText('6')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '字面 3，背面 2' }))
    expect(within(screen.getByRole('group', { name: '初爻' })).getByText('9')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '字面 2，背面 3' }))
    manualLineMode('按爻值录入')
    expect(within(screen.getByRole('group', { name: '初爻' })).getByRole('button', { name: '6', pressed: true })).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: '二爻' })).getByRole('button', { name: '7', pressed: true })).toBeInTheDocument()
    expect(button('查看排盘')).toBeDisabled()
    positions.slice(2).forEach((position, index) => selectLine(position, String(values[index + 2])))
    expect(button('查看排盘')).toBeEnabled()
    fireEvent.click(button('查看排盘'))
    expect(screen.getByRole('heading', { name: '本卦 火水未济' })).toBeInTheDocument()
    expect(screen.getByText('动爻 · 初爻、上爻')).toBeInTheDocument()
    expect(screen.getByText(/变卦 雷泽归妹/)).toBeInTheDocument()
    fireEvent.click(button('返回起卦'))
    manualLineMode('按铜钱面录入')
    expect(coinSide('初爻', 1, '字')).toHaveAttribute('aria-pressed', 'true')
    expect(button('查看排盘')).toBeDisabled()
  })

  it('批量输入校验位置，失败保留草稿，成功一次填入六组', () => {
    render(<TurtleCastingPage onGuide={() => {}} />)
    mode('coins')
    selectLine('初爻', '9')
    const batch = screen.getByLabelText('批量输入六爻值')
    for (const [input, error] of [
      ['6、7、10、7、8、9', '第 3 项（三爻）'],
      ['6 7 8 7 8', '缺少第 6 项（上爻）'],
      ['6 7 8 7 8 9 9', '第 7 项多余'],
    ]) {
      fireEvent.change(batch, { target: { value: input } })
      fireEvent.click(button('填入六爻'))
      expect(screen.getByRole('alert')).toHaveTextContent(error)
      expect(within(screen.getByRole('group', { name: '初爻' })).getByRole('button', { name: '9', pressed: true })).toBeInTheDocument()
    }
    fireEvent.change(batch, { target: { value: '6、7,8 7\n8，9' } })
    fireEvent.click(button('填入六爻'))
    positions.forEach((position, index) => expect(within(screen.getByRole('group', { name: position })).getByRole('button', { name: String(values[index]), pressed: true })).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(button('查看排盘'))
    expect(screen.getByRole('heading', { name: '本卦 火水未济' })).toBeInTheDocument()
  })

  it('重置清空已提交的摇卦和装饰动画，减少动态效果时仅显示结果', () => {
    vi.useFakeTimers()
    render(<TurtleCastingPage onGuide={() => {}} />)
    fireEvent.click(button('摇初爻'))
    fireEvent.click(button('重置六爻'))
    act(() => vi.runOnlyPendingTimers())
    expect(button('摇初爻')).toBeEnabled()
    fireEvent.click(screen.getByLabelText('减少动态效果'))
    fireEvent.click(button('摇初爻'))
    expect(button('摇下一爻')).toBeEnabled()
    expect(screen.queryByRole('button', { name: '跳过动画' })).not.toBeInTheDocument()
  })
})

it('解说目录跳转并高亮当前章节，滚动后更新高亮', () => {
  render(<SixLinesGuide />)
  fireEvent.click(button('解说目录 · 基础知识'))
  const nav = screen.getByRole('navigation', { name: '六爻解说目录' })
  const chapter = document.getElementById('liuyao-hexagrams')!
  const scroll = vi.fn()
  chapter.scrollIntoView = scroll
  fireEvent.click(within(nav).getByRole('button', { name: '六十四卦' }))
  expect(scroll).toHaveBeenCalledOnce()
  expect(chapter).toHaveFocus()
  expect(within(nav).getByRole('button', { name: '六十四卦', current: 'location' })).toBeInTheDocument()

  const passed = ['basics', 'coins', 'trigrams']
  for (const section of document.querySelectorAll<HTMLElement>('.turtle-guide .rules-section')) {
    vi.spyOn(section, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({
      y: passed.includes(section.id.replace('liuyao-', '')) ? 40 : 200,
    }))
  }
  fireEvent.scroll(window)
  expect(within(nav).getByRole('button', { name: '八卦', current: 'location' })).toBeInTheDocument()
})


it('按周易卦序绘制乾、坤、地雷复和火水未济，从上爻读到初爻', () => {
  render(<SixLinesGuide />)
  const cards = within(document.getElementById('liuyao-hexagrams')!).getAllByRole('listitem')
  expect(cards).toHaveLength(64)
  const displayedLines = (card: HTMLElement) => within(card).getAllByRole('img').map((line) => line.getAttribute('aria-label'))
  expect(cards[0]).toHaveTextContent('1. 乾为天')
  expect(displayedLines(cards[0])).toEqual(Array(6).fill('阳'))
  expect(cards[1]).toHaveTextContent('2. 坤为地')
  expect(displayedLines(cards[1])).toEqual(Array(6).fill('阴'))
  expect(cards[23]).toHaveTextContent('24. 地雷复')
  expect(cards[23]).toHaveTextContent('上卦 坤（地）')
  expect(cards[23]).toHaveTextContent('下卦 震（雷）')
  expect(displayedLines(cards[23])).toEqual(['阴', '阴', '阴', '阴', '阴', '阳'])
  expect(cards[63]).toHaveTextContent('64. 火水未济')
  expect(cards[63]).toHaveTextContent('上卦 离（火）')
  expect(cards[63]).toHaveTextContent('下卦 坎（水）')
  expect(displayedLines(cards[63])).toEqual(['阳', '阴', '阳', '阴', '阳', '阴'])
  const trigrams = within(document.getElementById('liuyao-trigrams')!).getAllByRole('listitem')
  expect(trigrams).toHaveLength(8)
  const thunder = trigrams.find((card) => card.textContent?.includes('震（雷）'))!
  expect(displayedLines(thunder)).toEqual(['阴', '阴', '阳'])
})
