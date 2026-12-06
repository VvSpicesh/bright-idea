import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { tryCopyPrompt } from '../features/ai/copyPrompt'
import { aiInterpretationEndpoint, requestAiInterpretation, validateAiInterpretation, type AiTask } from '../features/ai/interpretationClient'

type Reading = { paragraphs: string[] } | { error: string }
const resultTitles: Record<AiTask, string> = { small: '起课解读', turtle: '本卦解读', dream: '整梦解读' }
type Tab = 'analysis' | 'ai'
const storageKey = (task: AiTask, id: string) => `bright-idea:ai-reading:${task}:${id}`

export function removeSavedAiReading(task: AiTask, id: string) {
  try { localStorage.removeItem(storageKey(task, id)) } catch { /* Storage may be unavailable. */ }
}

export function ResultReadingTabs({ task, context, copyPrompt, recordKey, history = false, children, summary, titleId, bodyClass = '', showAnalysis, ready = true }: {
  task: AiTask
  context: string
  copyPrompt?: string
  recordKey?: string
  history?: boolean
  children: ReactNode
  summary?: ReactNode
  titleId?: string
  bodyClass?: string
  showAnalysis?: object
  ready?: boolean
}) {
  const id = useId()
  const [tab, setTab] = useState<Tab>('analysis')
  const [lastJump, setLastJump] = useState(showAnalysis)
  if (showAnalysis !== lastJump) {
    setLastJump(showAnalysis)
    if (showAnalysis) setTab('analysis')
  }

  return <>
    {copyPrompt && <header className="result-reading-header">
      <h3 id={titleId}>{resultTitles[task]}</h3>
      <CopyPrompt key={copyPrompt} prompt={copyPrompt} />
    </header>}
    {summary}
    {ready && <div className="mode-tabs result-reading-tabs" role="tablist" aria-label="结果解读"
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const next = event.key === 'Home' ? 'analysis' : event.key === 'End' ? 'ai' : tab === 'analysis' ? 'ai' : 'analysis'
        setTab(next)
        document.getElementById(`${id}-${next}-tab`)?.focus()
      }}>
      {(['analysis', 'ai'] as const).map((name) => <button key={name} type="button" role="tab"
        id={`${id}-${name}-tab`} aria-controls={`${id}-${name}`} aria-selected={tab === name} tabIndex={tab === name ? 0 : -1}
        className={tab === name ? 'mode-tab is-active' : 'mode-tab'} onClick={() => setTab(name)}>
        {name === 'analysis' ? '站内分析' : 'AI 解读'}
      </button>)}
    </div>}
    <div className={`result-reading-body ${bodyClass}`} id={`${id}-analysis`} role="tabpanel"
      aria-labelledby={ready ? `${id}-analysis-tab` : undefined} hidden={tab !== 'analysis'} tabIndex={0}>{children}</div>
    <div className="result-ai-panel" id={`${id}-ai`} role="tabpanel"
      aria-labelledby={`${id}-ai-tab`} hidden={!ready || tab !== 'ai'}>

      <div className={`result-reading-body ${bodyClass}`} role="region" aria-label="AI 解读内容" tabIndex={0}>
        <AiRequest key={recordKey} task={task} context={context} recordKey={recordKey} history={history} />
      </div>
    </div>
  </>
}

function CopyPrompt({ prompt }: { prompt: string }) {
  const [feedback, setFeedback] = useState<{ copied: boolean }>()
  const attempt = useRef(0)
  useEffect(() => {
    if (!feedback?.copied) return
    const timer = window.setTimeout(() => setFeedback(undefined), 1500)
    return () => window.clearTimeout(timer)
  }, [feedback])

  async function copy() {
    const current = ++attempt.current
    const copied = await tryCopyPrompt(prompt)
    if (current === attempt.current) setFeedback({ copied })
  }

  return <div className="result-copy-control">
    <button type="button" className="secondary-button result-ai-copy" onClick={() => void copy()}>复制提示词</button>
    {feedback?.copied && createPortal(<p className="result-copy-toast" role="status">提示词已复制</p>, document.body)}
    {feedback && !feedback.copied && <div className="result-copy-feedback">
      <p role="status">自动复制失败，请手动复制提示词</p>
      <textarea className="compact-input" aria-label="可手动复制的提示词" readOnly value={prompt} onFocus={(event) => event.currentTarget.select()} />
      <button className="secondary-button" type="button" onClick={() => setFeedback(undefined)}>关闭</button>
    </div>}
  </div>
}

function AiRequest({ task, context, recordKey, history }: { task: AiTask; context: string; recordKey?: string; history: boolean }) {
  const initial = useRef(context)
  const started = useRef(false)
  const cache = useRef(new Map<string, string[]>())
  const [settled, setSettled] = useState<{ context: string; result: Reading }>()
  const [attempt, setAttempt] = useState(0)
  const [saved] = useState(() => {
    if (!recordKey) return
    try {
      const text = localStorage.getItem(storageKey(task, recordKey))
      if (!text) return
      const entry = JSON.parse(text)
      return { context: entry.context, paragraphs: validateAiInterpretation({ paragraphs: entry.paragraphs }, task) }
    } catch { /* Old or unavailable storage does not affect the program result. */ }
  })
  const historicalView = history && initial.current === context
  const cached = cache.current.get(context) ?? (saved && ((historicalView && task !== 'dream') || saved.context === context) ? saved.paragraphs : undefined)
  const connected = Boolean(aiInterpretationEndpoint())
  const canRequest = connected && !cached && !historicalView
  const result: Reading | undefined = cached ? { paragraphs: cached } : settled?.context === context ? settled.result : undefined

  useEffect(() => {
    if (!canRequest) return
    const controller = new AbortController()
    let active = true
    let timeout: number | undefined
    const delay = started.current ? 250 : 0
    const debounce = window.setTimeout(async () => {
      started.current = true
      timeout = window.setTimeout(() => {
        controller.abort()
        setSettled({ context, result: { error: 'AI 解读超时。' } })
      }, 90_000)
      try {
        const paragraphs = await requestAiInterpretation(task, context, controller.signal)
        if (!active || controller.signal.aborted) return
        cache.current.set(context, paragraphs)

        setSettled({ context, result: { paragraphs } })
      } catch {
        if (active && !controller.signal.aborted) setSettled({ context, result: { error: '暂时无法生成 AI 解读。' } })
      } finally {
        window.clearTimeout(timeout)
      }
    }, delay)

    return () => {
      active = false
      window.clearTimeout(debounce)
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt, canRequest, context, recordKey, task])

  useEffect(() => {
    if (!cached || !recordKey || historicalView) return
    try { localStorage.setItem(storageKey(task, recordKey), JSON.stringify({ context, paragraphs: cached })) }
    catch { /* The response remains available for this view. */ }
  }, [cached, context, historicalView, recordKey, task])

  if (result && 'paragraphs' in result) return <div aria-label="AI 解读正文">{result.paragraphs.map((p, index) => <p key={index}>{p}</p>)}</div>
  if (result && 'error' in result) return <>
    <p role="alert">{result.error}</p>
    <button className="secondary-button" type="button" onClick={() => {
      setSettled(undefined)
      setAttempt((value) => value + 1)
    }}>重试</button>
  </>
  if (!connected) return <p>当前未连接 AI 服务</p>
  return historicalView ? <p>此记录暂无 AI 解读。</p> : <p role="status">AI 解读中</p>
}
