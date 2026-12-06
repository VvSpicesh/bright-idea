import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { type DreamImage, analyzeDream, buildDreamAiContext, buildDreamPrompt, searchDreamImages, traditionalDreamSource, type DreamDraft, type DreamRecord } from './dreamReading'
import { generateDreamReading } from './generateDreamReading'
import { searchTraditionalImages } from './traditionalImageSearch'
import { dreamAssociationQuestions, freudSourceUrl, searchFreudReferences } from './freudReferences'
import { ResultReadingTabs } from '../../components/InlineAiInterpretation'
import './dream.css'

const feelings = ['开心', '兴奋', '安心', '松了口气', '失望', '难过', '委屈', '愤怒', '害怕', '焦虑', '尴尬', '不舒服', '困惑', '没什么感觉'] as const
const neutralFeeling = '没什么感觉'

function readSubmission(draft: DreamDraft) {
  try {
    return { draft, reading: generateDreamReading(draft) }
  } catch {
    return { draft, reading: undefined }
  }
}

export function DreamPage({ record, onSave }: {
  record?: DreamRecord
  onSave?: (draft: DreamRecord) => boolean
}) {
  const id = useId()
  const [draft, setDraft] = useState<DreamDraft>(() => record ?? { dream: '', feeling: '' })
  const [submission, setSubmission] = useState(() => record && (record.reading ? { draft: record, reading: record.reading } : readSubmission(record)))

  const [saveFailed, setSaveFailed] = useState(false)
  const [formOpen, setFormOpen] = useState(true)
  const firstSuccess = useRef(false)
  const lastSave = useRef<{ record: DreamRecord; saved: boolean } | undefined>(undefined)
  const [validation, setValidation] = useState('')
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'analysis' | 'query'>('analysis')
  const [highlight, setHighlight] = useState<{ name: string }>()
  const dictionary = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!highlight) return
    const timer = window.setTimeout(() => setHighlight(undefined), 1400)
    return () => window.clearTimeout(timer)
  }, [highlight])

  const entryId = (name: string) => `${id}-image-${name}`
  function jumpToImage(name: string) {
    const target = document.getElementById(entryId(name))
    const panel = dictionary.current
    if (!target || !panel) return
    target.focus({ preventScroll: true })
    if (getComputedStyle(panel).overflowY === 'auto') {
      panel.scrollTop += target.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop
    } else {
      target.scrollIntoView?.({ block: 'nearest' })
    }
    setHighlight({ name })
  }
  const submitted = submission?.draft
  const reading = submission?.reading
  const compact = !!reading && mode === 'analysis' && !record
  const dreamInput = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const input = dreamInput.current
    if (!input || !compact) return
    function fit(field: HTMLTextAreaElement) {
      field.style.height = 'auto'
      const style = getComputedStyle(field)
      const border = field.offsetHeight - field.clientHeight
      const lineHeight = parseFloat(style.lineHeight) || 24
      const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
      field.style.height = `${Math.min(field.scrollHeight + border, 3 * lineHeight + padding + border)}px`
    }
    fit(input)
    let width = input.clientWidth
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      if (input.clientWidth === width) return
      width = input.clientWidth
      fit(input)
    })
    observer?.observe(input)
    return () => {
      observer?.disconnect()
      input.style.height = ''
    }
  }, [compact, draft.dream, formOpen])
  const analysis = submitted && analyzeDream(submitted)
  const { direct, related } = mode === 'query' ? searchDreamImages(query) : { direct: [], related: [] }
  const lookup = [query, ...(direct.length ? direct : related).map((image) => image.name)]
  const traditional = mode === 'query' ? [...new Map(lookup.flatMap(searchTraditionalImages).map((entry) => [entry.id, entry])).values()] : []
  const freud = mode === 'query' ? [...new Map(lookup.flatMap(searchFreudReferences).map((entry) => [entry.id, entry])).values()] : []

  function updateDraft(next: DreamDraft) {
    setDraft(next)
    setValidation('')
  }

  const selectedFeelings = draft.feeling.split('、')

  function toggleFeeling(feeling: (typeof feelings)[number]) {
    const next = selectedFeelings.includes(feeling)
      ? selectedFeelings.filter((item) => item !== feeling)
      : feeling === neutralFeeling ? [neutralFeeling] : [...selectedFeelings.filter((item) => item !== neutralFeeling), feeling]
    const updatedFeeling = feelings.filter((item) => next.includes(item)).join('、')
    updateDraft({ ...draft, feeling: updatedFeeling })
    if (submitted) submit({ ...submitted, feeling: updatedFeeling })
  }

  function submit(next: DreamDraft) {
    if (!next.dream.trim()) {
      setSubmission(undefined)
      setValidation('请输入梦境')
      return
    }
    setValidation('')
    const result = readSubmission({ ...next })
    setSubmission(result)
    if (!record && result.reading && !firstSuccess.current) {
      firstSuccess.current = true
      setFormOpen(false)
    }
    setSaveFailed(false)
    if (!result.reading || !onSave) return
    const previous = lastSave.current
    const existing = record ?? (previous?.record.dream === next.dream ? previous.record : undefined)
    if (!previous || previous.record.dream !== next.dream || previous.record.feeling !== next.feeling) {
      lastSave.current = { saved: false, record: { ...next, reading: result.reading,
        id: existing?.id ?? globalThis.crypto?.randomUUID?.() ?? `dream-${Date.now()}-${Math.random()}`,
        createdAt: existing?.createdAt ?? new Date().toISOString() } }
    }
    persist()
  }

  function persist() {
    const pending = lastSave.current
    if (!pending || pending.saved || !onSave) return
    pending.saved = onSave(pending.record)
    setSaveFailed(!pending.saved)
  }

  return <section className={record ? 'dream-page dream-record-detail' : 'content-panel dream-page'} aria-labelledby={record ? undefined : `${id}-title`}>
    {!record && <><div className="page-heading"><h2 id={`${id}-title`}>解梦</h2></div>
    <div className="mode-tabs" role="tablist" aria-label="解梦入口">
      <button type="button" role="tab" aria-selected={mode === 'analysis'} className={`mode-tab${mode === 'analysis' ? ' is-active' : ''}`} onClick={() => setMode('analysis')}>梦境分析</button>
      <button type="button" role="tab" aria-selected={mode === 'query'} className={`mode-tab${mode === 'query' ? ' is-active' : ''}`} onClick={() => setMode('query')}>意象查询</button>
    </div></>}
    {!record && mode === 'query' ? <div className="dream-panel dream-query-panel" role="tabpanel" aria-label="意象查询">
      <label className="field">搜索意象<input className="compact-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入意象关键词" /></label>
      <div className="dream-query-columns">
        <section aria-label="周公解梦">
          <h3>周公解梦</h3>
          <div className="dream-query-results" tabIndex={0}>
            {traditional.length > 0 ? <ul className="dream-dictionary">{traditional.map((entry) => <li key={entry.id}>
              <p>{entry.text}</p>
              <p className="dream-traditional-source">《{entry.book}》〈{entry.chapter}〉 <a href={entry.url} target="_blank" rel="noreferrer">查看出处</a></p>
            </li>)}</ul> : <p>{query.trim() ? '未找到对应的周公解梦条文。' : '输入关键词查询条文。'}</p>}
          </div>
        </section>
        <section aria-label="弗洛伊德 · 梦的解析">
          <h3>弗洛伊德 · 梦的解析</h3>
          <div className="dream-query-results" tabIndex={0}>
            {freud.length > 0 ? <ul className="dream-dictionary">{freud.map((entry) => <li key={entry.id}>
              <h4>{entry.kind} · {entry.title}</h4>
              <p>{entry.summary}</p>
              <p className="dream-traditional-source">《梦的解析》 · {entry.chapter} <a href={freudSourceUrl(entry.anchor)} target="_blank" rel="noreferrer">查看原文</a></p>
            </li>)}</ul> : <p>{query.trim() ? '未找到对应的《梦的解析》资料。' : '输入关键词查询案例或主题。'}</p>}
          </div>
        </section>
      </div>
    </div> : null}
    <div className={`dream-panel${submitted ? ' dream-panel-result' : ''}`} role="tabpanel" aria-label="梦境分析" hidden={!record && mode === 'query'}>
        {record && !onSave ? <>
          {record && <p className="data-note">记录时间 · <time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString('zh-CN')}</time></p>}
          <div><h3>梦境原文</h3><p className="dream-original dream-preview" tabIndex={0}>{draft.dream}</p></div>
          <div><h3>醒来后的感受</h3><div className="dream-feeling-options">{(draft.feeling || '未提供').split('、').map((item, index) => <span className="dream-feeling-tag" key={index}>{item}</span>)}</div></div>

        </> : <>
        {!record && <button type="button" className="mobile-fold-toggle" aria-expanded={formOpen} aria-controls={`${id}-dream-form`}
          onClick={() => setFormOpen(!formOpen)}>梦境与感受 <span>{draft.feeling || '未选感受'}</span></button>}
        <form id={`${id}-dream-form`} className="dream-inputs" data-open={record ? true : formOpen} onSubmit={(event) => {
          event.preventDefault()
          submit(draft)
        }}>
          <label className="field">梦境原文<textarea ref={dreamInput} className="compact-input dream-textarea" rows={compact ? 1 : 6} value={draft.dream} onChange={(event) => updateDraft({ ...draft, dream: event.target.value })} placeholder="可粘贴多段梦境" /></label>
          <fieldset className="dream-feelings">
            <legend>醒来后的感受（选填）</legend>
            <div className="dream-feeling-options">
              {feelings.map((feeling) => <button key={feeling} type="button" className="secondary-button"
                aria-pressed={selectedFeelings.includes(feeling)} onClick={() => toggleFeeling(feeling)}>{feeling}</button>)}
            </div>
          </fieldset>
          <div className="dream-actions">
            <button type="submit" className="primary-button">解读梦境</button>
          </div>
          {validation && <p className="error-text" role="alert">{validation}</p>}
        </form></>}
        {submitted ? <ResultReadingTabs task="dream" context={buildDreamAiContext(submitted)}
          copyPrompt={buildDreamPrompt(submitted)} history={!!record} recordKey={record?.id ?? lastSave.current?.record.id} bodyClass="dream-reading-body">
        <div className="dream-columns dream-columns-result">
        <section className="dream-analysis" aria-label="解读结果">

          {analysis ? <>
          {reading ? <>
            <section>
              <h3>关键情节</h3>
              <p><LinkedImages text={reading.episodes} matches={analysis.images} onJump={jumpToImage} /></p>
            </section>
            <section>
              <h3>情节转折与可能的情绪</h3>
              <p><LinkedImages text={reading.turning} matches={analysis.images} onJump={jumpToImage} /></p>
              {analysis.thread && <p>可回看的情节与感受 · {analysis.thread}。</p>}
            </section>
            <section>
              <h3>整体解读</h3>
              <p><LinkedImages text={reading.overall} matches={analysis.images} onJump={jumpToImage} /></p>
              {analysis.reflections.map((reflection) => <p key={reflection}>{reflection}</p>)}
              {submitted && <details className="dream-freud-reflection">
                <summary>弗洛伊德视角</summary>
                <p>站内联想提示 · 这些问题取材于你的梦境，供你自己核对。</p>
                <ul>{dreamAssociationQuestions(submitted).map((question) => <li key={question}>{question}</li>)}</ul>
                <p className="dream-traditional-source">阅读参考 · <a href={freudSourceUrl('Page_139')} target="_blank" rel="noreferrer">《梦的解析》第五章：梦的材料与来源</a></p>
              </details>}
            </section>
          </> : <p className="error-text" role="alert">暂时无法生成整梦解读。可以补充情节后重试，或复制本次梦境的提示词。</p>}
          {!reading && <button type="button" className="secondary-button" onClick={() => submit(draft)}>重试解读</button>}

          </> : <p>提交梦境后查看整梦解读。</p>}
        </section>
        <section className="dream-dictionary-panel" aria-label="意象字典" ref={dictionary}>
          <h3>意象字典</h3>
          <h4>本梦命中</h4>
          {analysis ? (analysis.images.length
            ? <DictionaryEntries entries={analysis.images} label="本梦命中的词条" entryId={entryId} highlighted={highlight?.name} />
            : <p>这段梦暂未匹配到词典意象</p>)
            : <p>提交梦境后查看自动匹配的词条。</p>}

        </section>
        </div>
        </ResultReadingTabs> : <p>提交梦境后查看整梦解读。</p>}
        <div className="dream-actions" hidden={!saveFailed}>
          {saveFailed && <><p role="alert">梦境保存失败，解读结果仍可查看。</p><button type="button" className="secondary-button" onClick={persist}>重试保存</button></>}
        </div>
    </div>
  </section>
}

function LinkedImages({ text, matches, onJump }: {
  text: string
  matches: readonly { image: DreamImage; term: string }[]
  onJump: (name: string) => void
}) {
  const parts = []
  let offset = 0
  while (offset < text.length) {
    const next = matches.map((match) => ({ ...match, at: text.indexOf(match.term, offset) }))
      .filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at || b.term.length - a.term.length)[0]
    if (!next) return <>{parts}{text.slice(offset)}</>
    parts.push(text.slice(offset, next.at), <button type="button" className="dream-image-link" key={next.at}
      onClick={() => onJump(next.image.name)}>{next.term}</button>)
    offset = next.at + next.term.length
  }
  return <>{parts}</>
}

function DictionaryEntries({ entries, label, entryId, highlighted }: {
  entries: readonly { image: DreamImage; term?: string }[]
  label: string
  entryId?: (name: string) => string
  highlighted?: string
}) {
  return <ul className="dream-dictionary" aria-label={label}>{entries.map(({ image, term }) => <li key={image.name}
    id={entryId?.(image.name)} tabIndex={entryId ? -1 : undefined} className={highlighted === image.name ? 'dream-image-highlight' : undefined}>
      <h4><span>{image.name}</span>{term && <> · <small>原文：{term}</small></>}</h4>
      <p>{image.hint}</p>
      <p>适用情境 · {image.context}</p>
      <TraditionalSource name={image.name} />
  </li>)}</ul>
}
function TraditionalSource({ name }: { name: DreamImage['name'] }) {
  const source = traditionalDreamSource(name)
  if (!source) return null
  return <p className="dream-traditional-source">传统说法 · 《{source.book}》〈{source.chapter}〉{' '}
    <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
  </p>
}