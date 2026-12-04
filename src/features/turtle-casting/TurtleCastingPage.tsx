import { useCallback, useEffect, useLayoutEffect, useRef, useState, type AnimationEventHandler, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { formatDateTimeLocal } from '../divination/methods'
import { castHexagram, castRapidHexagram, coinMappings, coinsToLine, defaultCoinMapping, fullHexagramName, lineTraits, parseLineBatch, positions, rapidFaceIsYang, shakeCoins, shakeSixCoins, type CoinFace, type CoinToss, type LineValue, type TurtleCastingRecord, type TurtleCastingHistoryEntry } from './casting'
import { TurtleCastingResult, type TurtleRuleChapter } from './TurtleCastingResult'
import { YaoLine } from './YaoDiagram'
import './turtle-casting.css'

const faceLabels = { front: '字面', back: '背面' }
function Coin({ face, onAnimationEnd }: { face: CoinFace; onAnimationEnd?: AnimationEventHandler<HTMLSpanElement> }) {
  return <span className="turtle-coin" aria-hidden="true" onAnimationEnd={onAnimationEnd}>
    {face === 'front' && <><b>乾</b><b>隆</b><b>通</b><b>寶</b></>}
  </span>
}

const emptyCoins = ['', '', ''] as const
const animationCleanupMs = 1100
type ShakeResult = { id: number; value?: LineValue; chart?: TurtleCastingRecord['chart']; mappingKey: keyof typeof coinMappings } & ({ mode: 'auto'; coins: CoinToss } | { mode: 'rapid'; coins: readonly CoinFace[] })

type CastingMode = 'auto' | 'rapid' | 'mixed' | 'rapid-manual'
const lineValues = [6, 7, 8, 9] as const
const castingModes: readonly CastingMode[] = ['auto', 'rapid', 'mixed', 'rapid-manual']

type SaveCastingRecord = (record: TurtleCastingHistoryEntry) => void

export function TurtleCastingPage({ onGuide, onRuleGuide, onSave }: { onGuide: () => void; onRuleGuide?: (chapter: TurtleRuleChapter) => void; onSave?: SaveCastingRecord }) {
  const [entry, setEntry] = useState<'auto' | 'manual'>('auto')
  const [method, setMethod] = useState<'three' | 'six'>('three')
  const mode = method === 'six' ? (entry === 'auto' ? 'rapid' : 'rapid-manual') : entry === 'auto' ? 'auto' : 'mixed'

  const controls = (
    <div className="mode-tabs turtle-mode-tabs" role="tablist" aria-label="起卦方式">
      <button className={entry === 'auto' ? 'mode-tab is-active' : 'mode-tab'} id="turtle-auto-tab" aria-controls="turtle-entry-panel" role="tab" aria-selected={entry === 'auto'} type="button" onClick={() => setEntry('auto')}>自动摇卦</button>
      <button className={entry === 'manual' ? 'mode-tab is-active' : 'mode-tab'} id="turtle-manual-tab" aria-controls="turtle-entry-panel" role="tab" aria-selected={entry === 'manual'} type="button" onClick={() => setEntry('manual')}>手动录入</button>
    </div>
  )
  const methodControl = (
    <fieldset className="turtle-method">
      <legend>起卦方法</legend>
      <label><input type="radio" name="turtle-method" checked={method === 'three'} onChange={() => setMethod('three')} />三枚逐爻</label>
      <label><input type="radio" name="turtle-method" checked={method === 'six'} onChange={() => setMethod('six')} />六枚速起</label>
    </fieldset>
  )

  return castingModes.map((session) => <CastingSession key={session} mode={session} visible={session === mode} onGuide={onGuide} onRuleGuide={onRuleGuide} onSave={onSave} controls={controls} methodControl={methodControl} entry={entry} />)
}

function CastingSession({ mode, visible, onGuide, onRuleGuide, onSave, controls, methodControl, entry }: { mode: CastingMode; visible: boolean; onGuide: () => void; onRuleGuide?: (chapter: TurtleRuleChapter) => void; onSave?: SaveCastingRecord; controls: ReactNode; methodControl: ReactNode; entry: 'auto' | 'manual' }) {
  const manual = mode === 'mixed'
  const manualRapid = mode === 'rapid-manual'
  const rapid = mode === 'rapid' || manualRapid
  const [question, setQuestion] = useState('')
  const [manualFaces, setManualFaces] = useState<readonly (CoinFace | '')[]>(() => positions.map(() => ''))
  const [mappingKey, setMappingKey] = useState<keyof typeof coinMappings>(defaultCoinMapping)
  const [time, setTime] = useState(() => formatDateTimeLocal(new Date()))
  const [{ entries, activeShake, revealed, rapidFaces: tossedFaces }, setCasting] = useState<{ entries: (CoinToss | LineValue)[]; activeShake: ShakeResult | null; revealed?: ShakeResult; rapidFaces?: readonly CoinFace[] }>({ entries: [], activeShake: null })
  const rapidFaces = manualRapid ? (manualFaces.every((face) => face !== '') ? manualFaces : undefined) : tossedFaces
  const [manualMode, setManualMode] = useState<'values' | 'coins'>('values')
  const [manualValues, setManualValues] = useState<(LineValue | undefined)[]>(() => positions.map(() => undefined))
  const [manualCoinRows, setManualCoinRows] = useState<readonly (readonly (CoinFace | '')[])[]>(() => positions.map(() => emptyCoins))
  const [batch, setBatch] = useState('')
  const [batchError, setBatchError] = useState('')
  const manualEntries = manualCoinRows.map((faces, index) => {
    const toss = faces.every((face) => face !== '') ? faces as CoinToss : undefined
    return manualMode === 'values' ? manualValues[index] ?? toss : toss
  })
  const [reduceMotion, setReduceMotion] = useState(false)
  const [record, setRecord] = useState<TurtleCastingRecord>()
  const savedResult = useRef<TurtleCastingHistoryEntry>(undefined)
  const shakeId = useRef(0)
  const run = useRef<Pick<TurtleCastingHistoryEntry, 'id' | 'savedAt'> | undefined>(undefined)
  const lastEntry = entries.at(-1)
  const lastToss = rapid ? rapidFaces : typeof lastEntry !== 'number' ? lastEntry : undefined
  const mapping = coinMappings[mappingKey]
  const completed = manual ? manualEntries.every((entry) => entry !== undefined)
    : rapid ? rapidFaces !== undefined : entries.length === positions.length
  const lineValue = (entry: CoinToss | LineValue) => typeof entry === 'number' ? entry : coinsToLine(entry, mapping)

  const prepared = revealed?.mappingKey === mappingKey ? revealed : undefined
  const immediateChart = prepared?.chart ?? (completed && mode === 'auto' ? castHexagram(entries.map(lineValue)) : undefined)

  const traceMarks = useRef<string[]>([])
  const trace = useCallback((id: number, stage: string) => {
    const label = `turtle ${mode} #${id} · ${stage}`
    performance.mark?.(label)
    traceMarks.current.push(label)
    if (traceMarks.current.length > 60) {
      const expired = traceMarks.current.shift()
      if (expired) performance.clearMarks?.(expired)
    }
  }, [mode])

  useLayoutEffect(() => {
    if (visible && activeShake) trace(activeShake.id, '动画 DOM 已挂载')
  }, [activeShake, trace, visible])

  useLayoutEffect(() => {
    if (!visible || !revealed) return
    const { id } = revealed
    trace(id, '落定币面与爻线 DOM 已更新')
    const frame = window.requestAnimationFrame(() => trace(id, '下一次绘制机会（rAF，绘制前）'))
    return () => window.cancelAnimationFrame(frame)
  }, [revealed, trace, visible])

  useEffect(() => {
    if (!activeShake) return
    const cleanup = window.setTimeout(() => {
      setCasting((current) => current.activeShake === activeShake ? { ...current, activeShake: null } : current)
    }, animationCleanupMs)
    return () => window.clearTimeout(cleanup)
  }, [activeShake])

  function reset() {
    run.current = undefined
    savedResult.current = undefined
    setCasting({ entries: [], activeShake: null })
    setManualValues(positions.map(() => undefined))
    setManualCoinRows(positions.map(() => emptyCoins))
    setBatch('')
    setBatchError('')
    setManualFaces(positions.map(() => ''))
    setRecord(undefined)
  }

  function finishAnimation(shake: ShakeResult, reason: string) {
    if (activeShake !== shake) return
    trace(shake.id, reason)
    setCasting((current) => current.activeShake === shake ? { ...current, activeShake: null } : current)
  }

  function shake(eventTime: number) {
    if (completed) return
    const id = ++shakeId.current
    const inputLag = performance.now() - eventTime
    trace(id, `点击处理（事件距处理 ${inputLag >= 0 ? `${inputLag.toFixed(1)} ms` : '不可比较'}）`)
    const outcome = rapid ? { mode: 'rapid' as const, coins: shakeSixCoins() }
      : { mode: 'auto' as const, coins: shakeCoins() }
    trace(id, '卦象预览计算开始')
    const value = outcome.mode === 'auto' ? coinsToLine(outcome.coins, mapping) : undefined
    const chart = outcome.mode === 'rapid' ? castRapidHexagram(outcome.coins)
      : entries.length === positions.length - 1 ? castHexagram([...entries.map(lineValue), coinsToLine(outcome.coins, mapping)]) : undefined
    const next: ShakeResult = { id, ...outcome, value, chart, mappingKey }
    trace(id, '卦象预览计算结束')
    const animated = !reduceMotion && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const activeShake = animated ? next : null
    flushSync(() => {
      setCasting((current) => next.mode === 'rapid'
        ? { entries: [], rapidFaces: next.coins, activeShake, revealed: next }
        : { entries: [...current.entries, next.coins], activeShake, revealed: next })
    })
  }

  function pickManualCoin(index: number, coin: number, face: CoinFace) {
    setManualCoinRows((rows) => rows.map((faces, row) => row === index
      ? faces.map((previous, column) => column === coin ? face : previous) : faces))
    setRecord(undefined)
  }

  function applyBatch() {
    const parsed = parseLineBatch(batch)
    if ('error' in parsed) {
      setBatchError(parsed.error)
      return
    }
    setManualValues(parsed.values)
    setBatchError('')
    setRecord(undefined)
  }

  function createRecord(): TurtleCastingRecord | undefined {
    if (!completed) return
    const castAt = new Date(time)
    if (Number.isNaN(castAt.getTime())) return
    const submitted = manual ? manualEntries.filter((entry) => entry !== undefined) : entries
    const values = submitted.map(lineValue)
    const outcome: Pick<TurtleCastingRecord, 'input' | 'chart'> = rapidFaces ? {
        input: { mode: manualRapid ? 'rapid-manual' : 'rapid', faces: rapidFaces, moving: 'not-applicable' },
        chart: immediateChart ?? castRapidHexagram(rapidFaces),
      } : {
        input: manual ? { mode: 'mixed', mapping, lines: submitted } : { mode: 'auto', mapping, tosses: entries as CoinToss[] },
        chart: immediateChart ?? castHexagram(values),
      }
    return {
      version: 1,
      kind: 'turtle-casting',
      question: question.trim() ? question : '',
      castAt: castAt.toISOString(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...outcome,
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = createRecord()
    if (!next) return
    if (!run.current) {
      run.current = {
        id: `turtle-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
        savedAt: new Date().toISOString(),
      }
    }
    const previous = savedResult.current
    const unchanged = previous?.id === run.current.id && previous.question === next.question &&
      previous.castAt === next.castAt && JSON.stringify(previous.chart) === JSON.stringify(next.chart)
    const entry = { ...next, ...run.current, useSpirit: unchanged ? previous.useSpirit : undefined }
    savedResult.current = entry
    setRecord(entry)
    onSave?.(entry)
  }

  if (!visible) return null
  if (record) return (
    <div className="turtle-layout">
      <TurtleCastingResult record={record} onRuleGuide={onRuleGuide} onUseSpirit={(useSpirit) => {
        if (!savedResult.current) return
        const next = { ...savedResult.current, useSpirit }
        savedResult.current = next
        setRecord(next)
        onSave?.(next)
      }} onBack={() => setRecord(undefined)} onReset={reset} />
    </div>
  )

  const progress = <ol className="turtle-progress" aria-label="六爻进度" aria-live="polite">{[...positions].reverse().map((position, displayIndex) => {
            const row = positions.length - 1 - displayIndex
            const entry = entries[row]
            const value = row === entries.length - 1 && prepared?.value !== undefined ? prepared.value : entry === undefined ? undefined : lineValue(entry)
            const traits = value === undefined ? undefined : lineTraits(value)
            const face = manualRapid ? manualFaces[row] : rapidFaces?.[row]
            const yang = immediateChart?.lines[row].yang ?? (face ? rapidFaceIsYang(face) : traits?.yang)
            return <li key={position} aria-current={!rapid && !completed && row === entries.length ? 'step' : undefined}>
              <strong>{position}</strong>
              {yang === undefined ? <span>{manualRapid ? '待录' : '待摇'}</span> : <span className="turtle-progress-line">
                <YaoLine yang={yang} />
                {traits && <span>{value} · {traits.moving ? '动' : '静'}</span>}
              </span>}
            </li>
          })}</ol>

  return (
    <div className="turtle-layout">
      <form className={entry === 'auto' ? 'form-panel turtle-form turtle-auto-form' : 'form-panel turtle-form'} onSubmit={submit} onChange={() => setRecord(undefined)}>
        <div className="page-heading"><h1>龟壳摇卦</h1><a className="text-button compact-button turtle-guide-link" href="#liuyao" onClick={(event) => { event.preventDefault(); onGuide() }}>六爻解说</a></div>
        <div className="turtle-fields">
        <label>所问事项<input className="compact-input" name="question" value={question} onChange={(event) => setQuestion(event.target.value)} /></label>
        <label>起卦时间（设备本地时间）<input className="compact-input" name="time" type="datetime-local" value={time} onChange={(event) => setTime(event.target.value)} required /></label>
        </div>
        {controls}
        <div className="turtle-setup">
        {methodControl}
        {!rapid && !manual && <label className="turtle-mapping">铜钱计分<select className="compact-input" value={mappingKey} onChange={(event) => setMappingKey(event.target.value === 'frontTwo' ? 'frontTwo' : 'frontThree')}>
          <option value="frontTwo">字面 2，背面 3</option><option value="frontThree">字面 3，背面 2</option>
        </select></label>}
          {manual && (          <fieldset className="turtle-method">
            <legend>三枚逐爻录入方式</legend>
            <label><input type="radio" name="manual-line-mode" checked={manualMode === 'values'} onChange={() => { setManualMode('values'); setRecord(undefined) }} />按爻值录入</label>
            <label><input type="radio" name="manual-line-mode" checked={manualMode === 'coins'} onChange={() => { setManualMode('coins'); setRecord(undefined) }} />按铜钱面录入</label>
          </fieldset>)}
          {manual && manualMode === 'coins' && <fieldset className="turtle-method">
            <legend>铜钱计分</legend>
            <label><input type="radio" name="manual-coin-mapping" checked={mappingKey === 'frontTwo'} onChange={() => setMappingKey('frontTwo')} />字面 2，背面 3</label>
            <label><input type="radio" name="manual-coin-mapping" checked={mappingKey === 'frontThree'} onChange={() => setMappingKey('frontThree')} />字面 3，背面 2</label>
          </fieldset>}
        </div>
        <div className="turtle-entry-panel" role="tabpanel" id="turtle-entry-panel" aria-labelledby={entry === 'auto' ? 'turtle-auto-tab' : 'turtle-manual-tab'}>
        {!manual && !manualRapid && <div className={rapid ? 'turtle-auto turtle-rapid' : 'turtle-auto'}>
          <div className="turtle-shaker">
            <div className={activeShake ? 'turtle-stage is-shaking' : 'turtle-stage'}>
              <div className="turtle-stage-group">
              <div className="turtle-shell" aria-hidden="true">龜</div>
              <div className="turtle-landed" role="group" aria-label="落定铜钱" aria-live="polite">
                {lastToss?.map((face, coin) => <span className="turtle-coin-face" key={coin}><Coin face={face} />{rapid && `${coin + 1} `}{faceLabels[face]}</span>)}
                {!lastToss && (rapid ? positions : [0, 1, 2]).map((slot) => <span key={slot} className="turtle-slot" aria-hidden="true" />)}
              </div>
              {activeShake && <div key={activeShake.id} className="turtle-rolling" aria-hidden="true">
                {activeShake.coins.map((face, coin) => <Coin key={coin} face={face} onAnimationEnd={activeShake.mode === 'rapid' || coin === activeShake.coins.length - 1 ? (event) => {
                  if (event.target === event.currentTarget && event.animationName === 'turtle-roll') finishAnimation(activeShake, '装饰动画结束')
                } : undefined} />)}
              </div>}
              </div>
            </div>
            <div className="turtle-motion-row">
            <label className="turtle-motion"><input type="checkbox" checked={reduceMotion} onChange={(event) => {
              setReduceMotion(event.target.checked)
              if (event.target.checked && activeShake) finishAnimation(activeShake, '减少动态效果')
            }} /> 减少动态效果</label>
              <button type="button" className="secondary-button turtle-skip" hidden={!activeShake} onClick={() => { if (activeShake) finishAnimation(activeShake, '跳过动画') }}>跳过动画</button>
            </div>
            <button type="button" className="primary-button turtle-shake" onClick={(event) => { if (event.detail < 2) shake(event.timeStamp) }} disabled={completed}>
              {rapid ? (completed ? '六爻已摇完' : '摇六枚铜钱') : completed ? '六爻已摇完' : entries.length ? '摇下一爻' : '摇初爻'}
            </button>
          </div>
          <div className="turtle-auto-preview">
          {progress}
          <div className="turtle-preview-outcome">
          {immediateChart && <div className="turtle-immediate" role="status" aria-label="即时卦象">
            <strong>本卦 {fullHexagramName(immediateChart.original)}</strong>
            {'changed' in immediateChart && immediateChart.changed && <span>变卦 {fullHexagramName(immediateChart.changed)}</span>}
          </div>}
          </div>
          </div>
        </div>}
        {manualRapid && <div className="turtle-auto turtle-manual-rapid">
          <div className="turtle-six-fields">
            {manualFaces.map((face, coin) => <label key={positions[coin]}>第 {coin + 1} 枚
              <select className="compact-input" value={face} onChange={(event) => {
                const face = event.target.value
                if (face === '' || face === 'front' || face === 'back') {
                  setManualFaces((current) => current.map((previous, index) => index === coin ? face : previous))
                }
              }}>
                <option value="">请选择</option><option value="front">字面</option><option value="back">背面</option>
              </select>
            </label>)}
          </div>
          {progress}
          <p>字面为阴，背面为阳。第 1 枚为初爻，第 6 枚为上爻。</p>
        </div>}
        {manual && <>
          {manualMode === 'values' ? <div className="turtle-batch">
            <label>批量输入六爻值<textarea className="compact-input" rows={2} value={batch} onChange={(event) => {
              setBatch(event.target.value)
              setBatchError('')
            }} placeholder="6、7、8、7、8、9" aria-invalid={Boolean(batchError)} aria-describedby={batchError ? 'turtle-batch-error' : undefined} /></label>
            <button className="secondary-button" type="button" onClick={applyBatch}>填入六爻</button>
            {batchError && <p id="turtle-batch-error" className="error-text" role="alert">{batchError}</p>}
          </div> : null}
          <div className="turtle-manual-lines">
            {manualMode === 'coins' && <div className="turtle-manual-row turtle-coin-heading">
              <strong aria-hidden="true" />
              <div className="turtle-face-picks">
                {[1, 2, 3].map((coin) => <span key={coin} id={`turtle-coin-heading-${coin}`}>第 {coin} 枚</span>)}
              </div>
              <span className="turtle-manual-value" aria-hidden="true" />
            </div>}
            {positions.map((position, index) => {
              const faces = manualCoinRows[index]
              const raw = manualEntries[index]
              return <div role="group" aria-label={position} className="turtle-manual-row" key={position}>
                <strong>{position}</strong>
                {manualMode === 'values' ? <div className="turtle-value-picks">
                  {lineValues.map((value) => <button className="turtle-pick" key={value} type="button" aria-pressed={raw !== undefined && lineValue(raw) === value} onClick={() => {
                    setManualValues((current) => current.map((old, row) => row === index ? value : old))
                    setRecord(undefined)
                  }}>{value}</button>)}
                </div> : <div className="turtle-face-picks">{faces.map((face, coin) => (
                  <div role="group" aria-labelledby={`turtle-coin-heading-${coin + 1}`} className="turtle-face-pair" key={coin}>
                    {(['front', 'back'] as const).map((side) => <button className="turtle-pick" key={side} type="button" aria-pressed={face === side} onClick={() => pickManualCoin(index, coin, side)}>{side === 'front' ? '字' : '背'}</button>)}
                  </div>
                ))}</div>}
                {manualMode === 'coins' && <span className="turtle-manual-value" aria-live="polite">{raw === undefined ? '待选' : lineValue(raw)}</span>}
              </div>
            })}
          </div>
        </>}
        </div>
        <div className="turtle-actions">
        <button className="primary-button" type="submit" disabled={!completed}>{manual ? '查看排盘' : '排卦'}</button>
        <button className="secondary-button" type="button" onClick={reset} disabled={!completed && !entries.length && !manualFaces.some(Boolean) && !manualValues.some(Boolean) && !manualCoinRows.some((faces) => faces.some(Boolean)) && !batch}>{rapid ? '重新起卦' : '重置六爻'}</button>
        </div>
      </form>
    </div>
  )
}
