import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DreamPage } from '../features/dream/DreamPage'
import type { DreamRecord } from '../features/dream/dreamReading'
import { exportRecordsJson, importRecordBackup, mergeHistory } from '../features/history/backup'
import { ResultReadingTabs, removeSavedAiReading } from './InlineAiInterpretation'
import { buildAiInterpretationPrompt, buildSmallAiContext } from '../features/ai/aiPrompt'
import { emptyRecordFilters, filterRecords, methodLabels } from '../features/history/records'
import { verificationStatuses, type DivinationRecord, type HistoryRecords, type VerificationStatus } from '../features/history/types'

import { formatTurtleRecordTime, fullHexagramName, turtleMethodLabels, turtleRecordTimestamp, type TurtleCastingHistoryEntry } from '../features/turtle-casting/casting'
import { TurtleCastingResult, type TurtleRuleChapter } from '../features/turtle-casting/TurtleCastingResult'

type HistoryItem =
  | { kind: 'small'; record: DivinationRecord; timestamp: number }
  | { kind: 'turtle'; record: TurtleCastingHistoryEntry; timestamp: number }
  | { kind: 'dream'; record: DreamRecord; timestamp: number }

const castingMethodGroups = [
  ...([['classic-six', '六宫小六壬'], ['xun-nine', '九宫小六壬']] as const).map(([key, label]) => ({
    type: 'small', label, options: Object.entries(methodLabels).map(([id, name]) => ({ id: `${key}:${id}`, name })),
  })),
  { type: 'turtle', label: '龟壳摇卦', options: Object.entries(turtleMethodLabels).map(([id, name]) => ({ id: `turtle:${id}`, name })) },
]

function AllCheckbox({ ids, selected, toggle, label }: { label: string; ids: readonly string[]; selected: readonly string[]; toggle: () => void }) {
  const count = ids.filter((id) => selected.includes(id)).length
  return <label className="record-select-all"><input aria-label={label} type="checkbox" checked={count === ids.length}
    ref={(input) => { if (input) input.indeterminate = count > 0 && count < ids.length }}
    onChange={toggle} /></label>
}

function toggleOptions(ids: readonly string[], selected: readonly string[]) {
  return ids.every((id) => selected.includes(id))
    ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])]
}

function smallCastTimestamp(record: DivinationRecord): number {
  const entered = record.time ? Date.parse(record.time.solarText.replace(' ', 'T')) : NaN
  return Number.isFinite(entered) ? entered : Date.parse(record.createdAt)
}

export function RecordsPage({ records, turtleRecords, dreamRecords, notice, onReplace, onUpdate, onClear, onRerun, onSaveTurtle, onRuleGuide }: {
  records: readonly DivinationRecord[]
  turtleRecords: readonly TurtleCastingHistoryEntry[]
  dreamRecords: readonly DreamRecord[]
  notice?: string
  onReplace: (history: HistoryRecords, message: string) => boolean
  onUpdate: (id: string, patch: { verificationStatus: VerificationStatus; actualResult: string; reviewNotes: string }) => void
  onClear: () => void
  onRerun: (record: DivinationRecord) => void
  onSaveTurtle: (record: TurtleCastingHistoryEntry) => void
  onRuleGuide: (chapter: TurtleRuleChapter) => void
}) {
  const [keyword, setKeyword] = useState('')
  const kinds = useMemo(() => ({ small: '小六壬', turtle: '龟壳摇卦', dream: '解梦' }), [])
  const [types, setTypes] = useState<HistoryItem['kind'][]>(['small', 'turtle', 'dream'])
  const [methods, setMethods] = useState<string[] | null>(null)
  const [review, setReview] = useState<string[] | null>(null)
  const methodGroups = castingMethodGroups.filter((group) => types.some((type) => type === group.type))
  const methodIds = methodGroups.flatMap((group) => group.options.map(({ id }) => id))
  const chosenMethods = methods ?? methodIds
  const chosenReview = review ?? verificationStatuses
  function toggleMethods(ids: string[]) {
    const next = toggleOptions(ids, chosenMethods)
    setMethods(next.length === methodIds.length ? null : next)
  }
  function toggleReview(ids: readonly string[]) {
    const next = toggleOptions(ids, chosenReview)
    setReview(next.length === verificationStatuses.length ? null : next)
  }
  const small = types.includes('small')
  const turtle = types.includes('turtle')
  const typeIds = Object.keys(kinds) as HistoryItem['kind'][]
  function changeTypes(next: HistoryItem['kind'][]) {
    setTypes(next)
    if (!next.includes('small')) {

      setReview(null)
    }
    const valid = castingMethodGroups.filter((group) => next.some((value) => value === group.type)).flatMap((group) => group.options.map(({ id }) => id))
    setMethods((current) => {
      if (!current) return null
      const remaining = current.filter((id) => valid.includes(id))
      return remaining.length === valid.length || (!remaining.length && current.length > 0) ? null : remaining
    })
  }
  const [selection, setSelection] = useState<{ id: string; kind: HistoryItem['kind']; edit?: boolean } | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const toggleScroll = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    if (toggleScroll.current !== undefined && listRef.current) listRef.current.scrollTop = toggleScroll.current
    toggleScroll.current = undefined
  }, [filtersOpen])
  const scrollPosition = useRef(0)
  useLayoutEffect(() => {
    if (!selection && listRef.current) listRef.current.scrollTop = scrollPosition.current
  }, [selection])

  function openRecord(item: HistoryItem, edit = false) {
    scrollPosition.current = listRef.current?.scrollTop ?? 0
    setSelection({ id: item.record.id, kind: item.kind, edit })
  }

  function removeRecord(kind: HistoryItem['kind'], id: string) {
    if (!window.confirm('确认删除这条记录？删除后无法恢复。')) return
    if (onReplace({
      records: kind === 'small' ? records.filter((item) => item.id !== id) : records,
      turtleRecords: kind === 'turtle' ? turtleRecords.filter((item) => item.id !== id) : turtleRecords,
      dreamRecords: kind === 'dream' ? dreamRecords.filter((item) => item.id !== id) : dreamRecords,
    }, '记录已删除。')) {
      const aiKey = kind === 'small' ? records.find((record) => record.id === id)?.runId : id
      if (aiKey) removeSavedAiReading(kind, aiKey)
      if (selection?.id === id && selection.kind === kind) setSelection(null)
    }
  }
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const selected = selection?.kind === 'small' ? records.find((record) => record.id === selection.id) : undefined
  const selectedTurtle = selection?.kind === 'turtle' ? turtleRecords.find((record) => record.id === selection.id) : undefined
  const selectedDream = selection?.kind === 'dream' ? dreamRecords.find((record) => record.id === selection.id) : undefined
  const total = records.length + turtleRecords.length + dreamRecords.length
  const filtered = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase()
    const latest: HistoryItem[] = [
      ...((small) ? filterRecords(records, { ...emptyRecordFilters, query: keyword }).filter((record) => !methods || methods.includes(`${record.ruleSystemId}:${record.method}`)).filter((record) => !review || review.includes(record.verificationStatus)).map((record) => ({ kind: 'small' as const, record, timestamp: smallCastTimestamp(record) })) : []),
      ...((turtle && !review) ? turtleRecords
        .filter((record) => !query || `${record.question} ${fullHexagramName(record.chart.original)}`.toLocaleLowerCase().includes(query))
        .filter((record) => !methods || methods.includes('turtle:' + record.input.mode))
        .map((record) => ({ kind: 'turtle' as const, record, timestamp: turtleRecordTimestamp(record) })) : []),
      ...((types.includes('dream') && !review && !methods) ? dreamRecords
        .filter((record) => !query || `${record.dream} ${record.feeling}`.toLocaleLowerCase().includes(query))
        .map((record) => ({ kind: 'dream' as const, record, timestamp: Date.parse(record.createdAt) })) : []),
    ]
    return latest.sort((left, right) => right.timestamp - left.timestamp)
  }, [records, turtleRecords, dreamRecords, keyword, types, methods, review, small, turtle])

  const exportAll = () => {
    const blob = new Blob([exportRecordsJson(records, turtleRecords, dreamRecords)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `bright-idea-records-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const importFile = async (file?: File) => {
    if (!file) return
    try {
      const imported = importRecordBackup(await file.text())
      const merged = mergeHistory({ records, turtleRecords, dreamRecords }, imported)
      if (onReplace(merged.history, `导入完成：新增 ${merged.added} 条，跳过已有 ${merged.skipped} 条。`)) setMessage(`导入完成：新增 ${merged.added} 条，跳过已有 ${merged.skipped} 条。`)
    } catch (error) {
      setMessage(error instanceof Error ? `导入失败：${error.message}` : '导入失败：文件无效')
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const closeDetail = () => setSelection(null)
  if (selectedTurtle) return <RecordDetailShell title="龟壳摇卦" onBack={closeDetail} onDelete={() => removeRecord('turtle', selectedTurtle.id)}>
    <TurtleCastingResult history record={selectedTurtle} onRuleGuide={onRuleGuide}
      editUseSpirit={selection?.edit} onUseSpirit={(useSpirit) => onSaveTurtle({ ...selectedTurtle, useSpirit })} />
  </RecordDetailShell>

  if (selectedDream) return <RecordDetailShell title="解梦" onBack={closeDetail} onDelete={() => removeRecord('dream', selectedDream.id)}>
    <DreamPage key={selectedDream.id} record={selectedDream} onSave={selection?.edit ? (updated) => onReplace({
      records, turtleRecords, dreamRecords: dreamRecords.map((item) => item.id === updated.id ? updated : item),
    }, '梦境已更新。') : undefined} />
  </RecordDetailShell>

  if (selected) return <RecordDetailShell title={selected.question || '未填写事项'} onBack={closeDetail} onDelete={() => removeRecord('small', selected.id)}>
    <RecordDetail record={selected} notice={notice || message} edit={selection?.edit} onUpdate={onUpdate} onRerun={() => onRerun(selected)} />
  </RecordDetailShell>

  return <section className="content-panel records-page" aria-labelledby="records-title">
    <header className="record-list-header">
    <div className="page-heading"><div><p className="eyebrow">本机数据</p><h2 id="records-title">记录</h2></div><span>{total} 条</span></div>
    {(message || notice) && <p className="page-notice" role="status">{message || notice}</p>}
    <button type="button" className="record-fold-toggle" aria-expanded={filtersOpen} aria-controls="record-filter-fields" onClick={() => {
      toggleScroll.current = listRef.current?.scrollTop
      setFiltersOpen(!filtersOpen)
    }}>筛选 <span>{[
      types.length !== typeIds.length && `类型 ${types.length} 项`,
      keyword.trim() && `关键词：${keyword.trim()}`,
      methods && `方式 ${methods.length} 项`,
      review && `复盘 ${review.length} 项`,
    ].filter(Boolean).join(' · ') || '全部记录'}</span></button>
    <div id="record-filter-fields" className="record-filter-fields" hidden={!filtersOpen}>
    <div className="record-tools record-filter-top">
      <fieldset className="record-type-options" aria-label="记录类型">
        <legend className="record-filter-heading"><span className="record-heading-line">记录类型 <AllCheckbox label="全选记录类型" ids={typeIds} selected={types} toggle={() => changeTypes(types.length === typeIds.length ? [] : typeIds)} /></span></legend>
        <div className="record-check-options">{typeIds.map((type) => <label key={type}>
        <input type="checkbox" checked={types.includes(type)} onChange={() => changeTypes(types.includes(type) ? types.filter((value) => value !== type) : [...types, type])} />{kinds[type]}
      </label>)}</div></fieldset>
      <label><span className="record-filter-heading">关键词</span><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="问题、卦名、梦境或复盘" /></label>
    </div>
    {methodGroups.length > 0 && <fieldset className="record-method-groups" aria-label="起卦方式">
        <legend className="record-filter-heading"><span className="record-heading-line">起卦方式 <AllCheckbox label="全选起卦方式" ids={methodIds} selected={chosenMethods} toggle={() => toggleMethods(methodIds)} /></span></legend>
        <div className="record-method-grid">{methodGroups.map(({ type, label, options }) => <fieldset key={label} className={type === 'turtle' ? 'record-turtle-methods' : undefined} aria-label={label}>
          <legend className="record-method-heading"><span className="record-heading-line">{label} {methodGroups.length > 1 && <AllCheckbox label={`全选${label}起卦方式`} ids={options.map(({ id }) => id)} selected={chosenMethods} toggle={() => toggleMethods(options.map(({ id }) => id))} />}</span></legend>
          <div className="record-check-options">{options.map(({ id, name }) => <label key={id}><input type="checkbox" checked={chosenMethods.includes(id)} onChange={() => toggleMethods([id])} />{name}</label>)}</div>
        </fieldset>)}</div>
      </fieldset>}
    {small && <div className="record-filter-bottom">
      <fieldset className="record-review-options" aria-label="复盘状态">
        <legend className="record-filter-heading"><span className="record-heading-line">复盘状态 <AllCheckbox label="全选复盘状态" ids={verificationStatuses} selected={chosenReview} toggle={() => toggleReview(verificationStatuses)} /></span></legend>
        <div className="record-check-options">
        {verificationStatuses.map((status) => <label key={status}><input type="checkbox" checked={chosenReview.includes(status)} onChange={() => toggleReview([status])} />{status === '未验证' ? '未复盘' : status}</label>)}</div>
      </fieldset>
    </div>}
    </div>
    <div className="record-actions-bar record-backup-actions">
      <button type="button" className="secondary-button" onClick={exportAll} disabled={!total}>导出全部</button>
      <button type="button" className="secondary-button" onClick={() => inputRef.current?.click()}>导入备份</button>
      <input ref={inputRef} className="visually-hidden" type="file" accept="application/json,.json" aria-label="选择记录备份文件" onChange={(event) => void importFile(event.target.files?.[0])} />
      <button type="button" className="danger-button" disabled={!total} onClick={() => {
        if (window.confirm('第一次确认：要清空全部本地记录吗？') && window.confirm('第二次确认：清空后无法恢复，仍要继续吗？')) onClear()
      }}>清空全部</button>
    </div>
    </header>
    {!total ? <div className="empty-state"><h3>还没有起课记录</h3><p>起课和成功解读的梦境会自动保存。</p></div>
      : !filtered.length ? <div className="empty-state"><h3>没有符合条件的记录</h3><p>调整关键词或筛选条件后再试。</p></div>
        : <div className="record-list" ref={listRef}>{filtered.map((item) => {
          const { record } = item
          const dreamPreview = item.kind === 'dream' ? item.record.dream.trim().replace(/\s+/g, ' ') : ''
          return <div className="record-row" key={`${item.kind}:${record.id}`}>
          <button type="button" className="record-card" onClick={() => openRecord(item)}>
            <span className="record-card-main"><strong>{item.kind === 'dream'
              ? dreamPreview.slice(0, 60) + (dreamPreview.length > 60 ? '…' : '')
              : item.record.question || '未填写事项'}</strong><small>{item.kind === 'turtle' ? formatTurtleRecordTime(item.record) : new Date(item.timestamp).toLocaleString()}</small></span>
            {item.kind === 'dream' ? <span>解梦 · 梦境记录</span> : item.kind === 'turtle' ? <>
              <span>龟壳摇卦 · {turtleMethodLabels[item.record.input.mode]}</span>
              <span>本卦：{fullHexagramName(item.record.chart.original)}</span>
            </> : <>
              <span>{item.record.ruleSystemId === 'classic-six' ? '六宫' : '九宫'} · {methodLabels[item.record.method]} · {item.record.verificationStatus}</span>
              <span>三传：{item.record.passes.map((pass) => pass.name).join(' → ')}</span>
            </>}
          </button>
          <div className="record-row-actions">
            <button type="button" className="secondary-button" onClick={() => openRecord(item, true)}>编辑</button>
            <button type="button" className="danger-button" onClick={() => removeRecord(item.kind, record.id)}>删除</button>
          </div>
          </div>
        })}</div>}
  </section>
}

function RecordDetailShell({ title, onBack, onDelete, children }: { title: string; onBack: () => void; onDelete: () => void; children: ReactNode }) {
  return <section className="content-panel record-detail-shell" aria-labelledby="record-title">
    <header className="page-heading record-detail-header">
      <h2 id="record-title">{title}</h2>
      <div className="record-row-actions">
        <button type="button" className="secondary-button" onClick={onBack}>返回列表</button>
        <button type="button" className="danger-button" onClick={onDelete}>删除</button>
      </div>
    </header>
    <div className="record-detail-content" role="region" aria-label="记录详情正文" tabIndex={0}>{children}</div>
  </section>
}

function RecordDetail({ record, notice, onUpdate, onRerun, edit }: {
  edit?: boolean
  record: DivinationRecord
  notice?: string
  onUpdate: RecordsPagePropsUpdate
  onRerun: () => void
}) {
  const promptContext = {
    question: record.question, systemName: record.systemName, inputMethod: methodLabels[record.method],
    originalInput: record.originalInput, passes: record.passes, interpretationDirection: record.direction,
    sourceDetails: record.time && `公历时间：${record.time.solarText}；农历日期：${record.time.lunarText}；时辰：${record.time.shichenName}；原始数字：${record.inputs.join('、')}`,
  }
  return <section className="record-detail record-detail-reading">
    <ResultReadingTabs key={record.runId} task="small" context={buildSmallAiContext(promptContext)}
      copyPrompt={buildAiInterpretationPrompt(promptContext, record.question)} recordKey={record.runId} history>
    {notice && <p className="page-notice" role="status">{notice}</p>}
    <dl className="record-metadata"><div><dt>起课时间</dt><dd>{new Date(record.createdAt).toLocaleString()}</dd></div><div><dt>体系</dt><dd>{record.systemName}</dd></div><div><dt>起课方式</dt><dd>{methodLabels[record.method]}</dd></div><div><dt>规则版本</dt><dd>{record.ruleVersion}</dd></div><div><dt>原始输入</dt><dd>{record.originalInput || '未填写'}</dd></div><div><dt>最终取数</dt><dd>{record.inputs.join('、')}</dd></div><div><dt>解读分类</dt><dd>{record.direction} · {record.intent}</dd></div><div><dt>最后修改</dt><dd>{new Date(record.updatedAt).toLocaleString()}</dd></div></dl>
    {record.characters && <section className="snapshot-section"><h3>文字输入</h3>{record.characters.map((entry, index) => <p key={`${entry.original}-${index}`}>{entry.original} → {entry.traditional}：数据笔画 {entry.dataStrokeCount ?? '未找到'}，最终笔画 {entry.finalStrokeCount ?? '未设定'}{entry.manualStrokeCount ? `（手工修正 ${entry.manualStrokeCount}）` : ''}</p>)}</section>}
    {record.time && <section className="snapshot-section"><h3>时间输入</h3><p>公历：{record.time.solarText}</p><p>农历：{record.time.lunarText}</p><p>时辰：{record.time.shichenName}（{record.time.shichenIndex}）</p></section>}
    <section className="snapshot-section"><h3>三传快照</h3><div className="snapshot-passes">{record.passes.map((pass, index) => <article key={`${index}-${pass.name}`}><small>{['初传', '中传', '末传'][index]}</small><strong>{pass.name}</strong><span>{pass.element} · {pass.direction || '未设定'}</span><span>{pass.keywords.join('、') || '未设定'}</span></article>)}</div></section>
    <section className="snapshot-section"><h3>当时的解读</h3><h4>一句话结论</h4><p>{record.interpretation.summary}</p><h4>发展过程</h4>{record.interpretation.passReadings.map((text) => <p key={text}>{text}</p>)}<h4>关键转折</h4>{record.interpretation.turningPoints.map((text) => <p key={text}>{text}</p>)}<h4>行动建议</h4><p>{record.interpretation.advice}</p><h4>判断依据</h4><ul>{record.interpretation.evidence.map((text) => <li key={text}>{text}</li>)}</ul></section>
    <section className="snapshot-section review-form"><h3>结果复盘</h3><label>验证状态<select autoFocus={edit} value={record.verificationStatus} onChange={(event) => onUpdate(record.id, { verificationStatus: event.target.value as VerificationStatus, actualResult: record.actualResult, reviewNotes: record.reviewNotes })}>{verificationStatuses.map((status) => <option key={status}>{status}</option>)}</select></label><label>实际结果<textarea value={record.actualResult} onChange={(event) => onUpdate(record.id, { verificationStatus: record.verificationStatus, actualResult: event.target.value, reviewNotes: record.reviewNotes })} /></label><label>复盘备注<textarea value={record.reviewNotes} onChange={(event) => onUpdate(record.id, { verificationStatus: record.verificationStatus, actualResult: record.actualResult, reviewNotes: event.target.value })} /></label></section>
    <div className="detail-actions"><button type="button" className="primary-button" onClick={onRerun}>按当前规则重新起课</button></div>
    </ResultReadingTabs>
  </section>
}

type RecordsPagePropsUpdate = (id: string, patch: { verificationStatus: VerificationStatus; actualResult: string; reviewNotes: string }) => void
