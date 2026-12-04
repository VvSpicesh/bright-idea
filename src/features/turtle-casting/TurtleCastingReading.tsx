import { useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fullHexagramName, hexagramCatalog, positions, type TurtleCastingRecord } from './casting'
import { YaoDiagram } from './YaoDiagram'
import {
  buildTurtleReadingPrompt, hexagramDetail, hexagramText, lineDetail, movingLineText,
  defaultSearchTopic, financeQuestionCheck, readingScenes, sceneCheck, sceneTopicCheck, sceneTopicOptions,
  searchScene, searchSceneReference, zhouyiSource, type ReadingScene,
} from './turtleReading'

type Clause = { original: string; plain: string }
type Hexagram = TurtleCastingRecord['chart']['original']

function FeaturedText({ text, label }: { text?: Clause; label: '卦辞原文' | '爻辞原文' }) {
  return <div className="turtle-featured-text">
    <p className="turtle-featured-original">{label} · {text?.original ?? '尚未收录'}</p>
    <p>白话 · {text?.plain ?? '尚未收录'}</p>
  </div>
}

function ClauseNotes({ clauses, featured }: { clauses?: readonly Clause[]; featured?: Clause }) {
  const notes = clauses?.filter((clause) => clause.plain !== featured?.plain)
  if (!notes?.length) return null
  return <dl className="turtle-clause-reading">{notes.map((clause) => <div key={clause.original}>
    <dt>{clause.original}</dt>
    <dd>{clause.plain}</dd>
  </div>)}</dl>
}

function HexagramReading({ hexagram }: { hexagram: Hexagram }) {
  const text = hexagramText(hexagram.number)
  const detail = hexagramDetail(hexagram.number)
  const shape = hexagramCatalog[hexagram.number - 1]
  return <>
    <details open>
      <summary>{fullHexagramName(hexagram)}逐句白话与卦象</summary>
      {shape && detail && <div className="turtle-reading-shape">
        <YaoDiagram upper={shape.upper.lines} lower={shape.lower.lines} />
        <div>
          <p>上卦 {shape.upper.name}（{shape.upper.image}），下卦 {shape.lower.name}（{shape.lower.image}）</p>
          <p>卦象说明 · {detail.image}</p>
        </div>
      </div>}
      <ClauseNotes clauses={detail?.judgment} featured={text?.judgment} />
      {detail && <p>可观察的变化 · {detail.watch}</p>}
      {text?.extra && <details open>
        <summary>{text.extra.label}（附录）</summary>
        <p>原文 · {text.extra.original}</p>
        <p>白话 · {text.extra.plain}</p>
      </details>}
      <a href={text?.source ?? zhouyiSource} target="_blank" rel="noreferrer">查阅《周易》原典</a>
    </details>
  </>
}

function changedRelationship(original: Hexagram, changed: Hexagram) {
  if (original.number === 24 && changed.number === 2) {
    return '复卦由下方一阳表示回转的起点。初爻转阴后成为全阴的坤，侧重点从及时纠偏转到让已有调整被稳稳承接。可核对回正的做法有无明确的承接者、支持与持续的安排。'
  }
  return `对照${fullHexagramName(original)}与${fullHexagramName(changed)}的白话，核对翻爻所提示的条件是否在实际情况中出现。`
}

function revealMovingTitle(title: HTMLElement) {
  for (let container = title.parentElement; container; container = container.parentElement) {
    if (!/^(auto|scroll|overlay)$/.test(getComputedStyle(container).overflowY) || container.scrollHeight <= container.clientHeight) continue
    const offset = title.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientTop
    container.scrollTop += offset - 8
    return
  }
  title.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

export default function TurtleCastingReading({ record, movingId, jump, useSpiritPanel }: {
  record: TurtleCastingRecord
  movingId: string
  jump?: { position: (typeof positions)[number] }
  useSpiritPanel?: import('react').ReactNode
}) {
  useLayoutEffect(() => {
    if (!jump) return
    const details = document.getElementById(`${movingId}-${jump.position}`)
    const title = details?.querySelector('summary')
    if (!(details instanceof HTMLDetailsElement) || !title) return

    details.open = true
    title.focus({ preventScroll: true })
    revealMovingTitle(title)
    title.classList.add('turtle-moving-target')
    const timer = window.setTimeout(() => title.classList.remove('turtle-moving-target'), 1400)
    return () => {
      window.clearTimeout(timer)
      title.classList.remove('turtle-moving-target')
    }
  }, [jump, movingId])
  const [copyFeedback, setCopyFeedback] = useState<{ success: boolean }>()
  useEffect(() => {
    if (!copyFeedback?.success) return
    const timer = window.setTimeout(() => setCopyFeedback(undefined), 1500)
    return () => window.clearTimeout(timer)
  }, [copyFeedback])
  const [scene, setScene] = useState<ReadingScene>('通用')
  const [topic, setTopic] = useState<string>()
  const isSearch = scene === searchScene
  const [topicName, topicCheck] = sceneTopicCheck(scene, topic ?? (isSearch ? defaultSearchTopic(record.question) : undefined))
  const search = isSearch ? searchSceneReference(record.question, topicName) : undefined
  const questionCheck = financeQuestionCheck(scene, record.question)
  const prompt = () => buildTurtleReadingPrompt(record, scene, topicName)

  function changeScene(next: ReadingScene, nextTopic?: string) {
    setScene(next)
    setTopic(nextTopic)
    setCopyFeedback(undefined)
  }
  const { chart } = record
  const movingChart = 'movingLines' in chart ? chart : undefined
  const changed = movingChart?.changed
  const moving = movingChart?.lines.filter((line) => line.moving) ?? []
  const original = chart.original

  async function copyPrompt() {
    const text = prompt()
    try {
      await navigator.clipboard.writeText(text)
      setCopyFeedback({ success: true })
    } catch {
      setCopyFeedback({ success: false })
    }
  }

  return <section className="result-panel turtle-reading" aria-labelledby="turtle-reading-title">
    <div className="turtle-reading-toolbar">
      <h3 id="turtle-reading-title">本卦解读</h3>
      <button className="secondary-button turtle-reading-copy" type="button" onClick={() => void copyPrompt()}>复制解读提示词</button>
    </div>
    {copyFeedback?.success && createPortal(
      <p className="turtle-copy-toast" role="status">解读提示词已复制</p>,
      document.body,
    )}
    {copyFeedback && !copyFeedback.success && <div className="turtle-copy-feedback">
      <p role="status">自动复制失败，请手动复制提示词</p>
      <textarea className="compact-input" aria-label="可手动复制的提示词" readOnly value={prompt()} onFocus={(event) => event.currentTarget.select()} />
      <button className="secondary-button" type="button" onClick={() => setCopyFeedback(undefined)}>关闭</button>
    </div>}
    <div className="turtle-reading-body" role="region" aria-label="解读正文" tabIndex={0}>
    <section className="turtle-reading-block">
    <FeaturedText text={hexagramText(original.number)?.judgment} label="卦辞原文" />
    {record.question && <p>原问题 · {record.question}</p>}
    <fieldset className="turtle-method turtle-reading-scenes">
      <legend>场景参考</legend>
      {readingScenes.map((option) => <label key={option}>
        <input type="radio" name="turtle-reading-scene" checked={scene === option} onChange={() => changeScene(option)} />{option}
      </label>)}
    </fieldset>
    <label className="turtle-scene-topic">解读重点 <select value={topicName} onChange={(event) => changeScene(scene, event.target.value)}>
      {sceneTopicOptions(scene).map(([name]) => <option key={name}>{name}</option>)}
    </select></label>
    <div className="turtle-scene-reference" aria-live="polite">
      {search ? <>
        {search.safety && <p role="status"><strong>{search.safety}</strong></p>}
        <p><strong>已知事实与待核对线索</strong> · {topicCheck}</p>
        <p><strong>卦象提示</strong> · {search.chartNote}</p>
      </> : <>
        <p>{scene} · {sceneCheck(original.number, scene)}</p>
        <p>{topicName}核对点 · {topicCheck}</p>
        {questionCheck && <p>原问题核对点 · {questionCheck}</p>}
        {moving.map((line) => <p key={line.position}>{line.position} · {lineDetail(original.number, line.position)?.watch}</p>)}
      </>}
    </div>
    </section>
    {useSpiritPanel}
    {changed && <section className="turtle-reading-block">
      <h3>动爻解读</h3>
      <ol className="turtle-moving-reading">{moving.map((line) => {
        const { position } = line
        const text = movingLineText(original.number, position)
        const detail = lineDetail(original.number, position)
        const index = positions.indexOf(position)
        const lower = index < 3
        const trigram = lower ? original.lower : original.upper
        return <li key={position}>
          <details id={`${movingId}-${position}`} open>
            <summary>{position}（{text?.label}）原文、白话和爻位</summary>
            <FeaturedText text={text} label="爻辞原文" />
            <ClauseNotes clauses={detail?.clauses} featured={text} />
            <p>爻位说明 · {position}是{lower ? '下卦' : '上卦'}{trigram}自下而上的第 {index % 3 + 1} 爻，本卦为{line.yang ? '阳' : '阴'}爻。这里以{original.name}卦该爻原文为依据，用爻位说明它在卦中的位置。</p>
            <p>值得留意 · {detail?.watch}</p>
          </details>
        </li>
      })}</ol>
      {moving.length > 1 && <p>合看提示 · {moving.map((line) => line.position).join('、')}同时变化。
        {original.upper !== changed.upper && original.lower !== changed.lower
          ? '上下卦都变，既要核对各条爻辞指向的内部条件，也要看外部回应是否随之改变。'
          : '变化集中于一组爻，先对照这组爻辞指出的几个条件是否同时成立，另一卦仍可作为比较。'}
        条目顺序按卦图爻位排列。</p>}
      <h3>变卦解读 · {fullHexagramName(changed)}</h3>
      <FeaturedText text={hexagramText(changed.number)?.judgment} label="卦辞原文" />
      <p>{moving.map((line) => `${line.position}${line.yang ? '由阳变阴' : '由阴变阳'}`).join('，')}。上卦{original.upper === changed.upper ? `仍为${changed.upper}` : `由${original.upper}变为${changed.upper}`}，下卦{original.lower === changed.lower ? `仍为${changed.lower}` : `由${original.lower}变为${changed.lower}`}。</p>
      <p>{changedRelationship(original, changed)}</p>
      <HexagramReading hexagram={changed} />
    </section>}
    <section className="turtle-reading-block">
      <HexagramReading hexagram={original} />
    </section>
    </div>
  </section>
}
