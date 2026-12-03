import { useLayoutEffect, useRef, useState } from 'react'
import { formatDateTimeLocal } from '../divination/methods'
import { fullHexagramName, hexagramCatalog, positions, type TurtleCastingRecord } from './casting'
import { YaoDiagram } from './YaoDiagram'
import {
  buildTurtleReadingPrompt, hexagramDetail, hexagramText, lineDetail, movingLineText,
  readingScenes, sceneCheck, zhouyiSource, type ReadingScene,
} from './turtleReading'

type Clause = { original: string; plain: string }
type Hexagram = TurtleCastingRecord['chart']['original']

function ClauseReading({ clauses, line }: { clauses: readonly Clause[]; line?: boolean }) {
  return <dl className="turtle-clause-reading">{clauses.map((clause, index) => <div key={index}>
    <dt>{line ? '爻辞原文' : '卦辞原文'} · {clause.original}</dt>
    <dd>{line ? '白话说明' : '逐句白话'} · {clause.plain}</dd>
  </div>)}</dl>
}

function HexagramReading({ hexagram }: { hexagram: Hexagram }) {
  const text = hexagramText(hexagram.number)
  const detail = hexagramDetail(hexagram.number)
  const shape = hexagramCatalog[hexagram.number - 1]
  return <>
    <p>整体卦义 · {text?.judgment.plain ?? '尚未收录'}</p>
    <details open>
      <summary>{fullHexagramName(hexagram)}卦辞原文、逐句白话与卦象</summary>
      {shape && detail && <div className="turtle-reading-shape">
        <YaoDiagram upper={shape.upper.lines} lower={shape.lower.lines} />
        <div>
          <p>上卦 {shape.upper.name}（{shape.upper.image}），下卦 {shape.lower.name}（{shape.lower.image}）</p>
          <p>卦象说明 · {detail.image}</p>
        </div>
      </div>}
      {text && <ClauseReading clauses={detail?.judgment ?? [text.judgment]} />}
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
  const base = hexagramText(original.number)?.judgment.plain
  const next = hexagramText(changed.number)?.judgment.plain
  return `本卦描述的处境是：${base ?? original.name} 翻爻之后，变卦提示另一组需要观察的条件：${next ?? changed.name} 可对照这些条件是否随实际变化出现。`
}

export default function TurtleCastingReading({ record }: { record: TurtleCastingRecord }) {
  const [status, setStatus] = useState('')
  const [manualCopy, setManualCopy] = useState('')
  const readingBody = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (manualCopy && readingBody.current) readingBody.current.scrollTop = 0
  }, [manualCopy])
  const [scene, setScene] = useState<ReadingScene>('通用')
  const { chart } = record
  const movingChart = 'movingLines' in chart ? chart : undefined
  const changed = movingChart?.changed
  const moving = movingChart?.lines.filter((line) => line.moving) ?? []
  const original = chart.original

  async function copyPrompt() {
    const prompt = buildTurtleReadingPrompt(record, scene)
    try {
      await navigator.clipboard.writeText(prompt)
      setManualCopy('')
      setStatus('解读提示词已复制')
    } catch {
      setManualCopy(prompt)
      setStatus('自动复制失败，请手动复制下方提示词')
    }
  }

  return <section className="result-panel turtle-reading" aria-labelledby="turtle-reading-title">
    <div className="turtle-reading-toolbar">
      <div>
        <h3 id="turtle-reading-title">本卦解读</h3>
        {status && <p role="status">{status}</p>}
      </div>
      <button className="secondary-button turtle-reading-copy" type="button" onClick={() => void copyPrompt()}>复制解读提示词</button>
    </div>
    <div ref={readingBody} className="turtle-reading-body" role="region" aria-label="解读正文" tabIndex={0}>
      {manualCopy && <textarea className="compact-input" aria-label="可手动复制的提示词" readOnly value={manualCopy} onFocus={(event) => event.currentTarget.select()} />}
      <p>起卦时间 · {formatDateTimeLocal(new Date(record.castAt)).replace('T', ' ')}</p>
    {record.question && <p>原问题 · {record.question}</p>}
    <HexagramReading hexagram={original} />
    <fieldset className="turtle-method turtle-reading-scenes">
      <legend>场景参考</legend>
      {readingScenes.map((option) => <label key={option}>
        <input type="radio" name="turtle-reading-scene" checked={scene === option} onChange={() => {
          setScene(option)
          setStatus('')
          setManualCopy('')
        }} />{option}
      </label>)}
    </fieldset>
    <div className="turtle-scene-reference" aria-live="polite">
      <p>{scene} · {sceneCheck(original.number, scene)}</p>
      {moving.map((line) => <p key={line.position}>{line.position} · {lineDetail(original.number, line.position)?.watch}</p>)}
    </div>
    {changed && <>
      <h3>动爻解读</h3>
      <ol className="turtle-moving-reading">{moving.map((line) => {
        const { position } = line
        const text = movingLineText(original.number, position)
        const detail = lineDetail(original.number, position)
        const index = positions.indexOf(position)
        const lower = index < 3
        const trigram = lower ? original.lower : original.upper
        return <li key={position}>
          <details open>
            <summary>{position}（{text?.label}）原文、白话和爻位</summary>
            {text && <ClauseReading clauses={detail?.clauses ?? [text]} line />}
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
      <p>{moving.map((line) => `${line.position}${line.yang ? '由阳变阴' : '由阴变阳'}`).join('，')}。上卦{original.upper === changed.upper ? `仍为${changed.upper}` : `由${original.upper}变为${changed.upper}`}，下卦{original.lower === changed.lower ? `仍为${changed.lower}` : `由${original.lower}变为${changed.lower}`}。</p>
      <p>{changedRelationship(original, changed)}</p>
      <HexagramReading hexagram={changed} />
    </>}
    </div>
  </section>
}
