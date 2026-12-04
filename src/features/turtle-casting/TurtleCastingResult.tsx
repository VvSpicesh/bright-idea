import { lazy, Suspense, useId, useState } from 'react'
import { formatTurtleRecordTime, fullHexagramName, type positions, type TurtleCastingRecord } from './casting'
import { YaoLine } from './YaoDiagram'
import { buildNaJia, type UseSpiritChoice } from './naJia'
import { UseSpirit } from './UseSpirit'
import { ChartExplanation } from './ChartRules'

const TurtleCastingReading = lazy(() => import('./TurtleCastingReading'))

export type TurtleRuleChapter = 'chart-rules' | 'yongshen'

export function TurtleCastingResult({ record, onBack, onReset, onDelete, onUseSpirit, onRuleGuide, backLabel = '返回起卦' }: { record: TurtleCastingRecord; onBack?: () => void; onReset?: () => void; onDelete?: () => void; onUseSpirit?: (choice: UseSpiritChoice) => void; onRuleGuide?: (chapter: TurtleRuleChapter) => void; backLabel?: string }) {
  const movingId = useId()
  const [jump, setJump] = useState<{ position: (typeof positions)[number] }>()
  const { chart } = record
  const layout = buildNaJia(chart)
  const movingChart = 'movingLines' in chart ? chart : undefined
  const changed = movingChart?.changed
  return <section className="turtle-result" aria-live="polite">
    <div className="result-panel turtle-result-chart">
    <div className="turtle-chart-body" role="region" aria-label="卦盘内容" tabIndex={0}>
    <h2>本卦 {fullHexagramName(chart.original)}</h2>
    <p>第 {chart.original.number} 卦 · 上卦 {chart.original.upper} · 下卦 {chart.original.lower}</p>
    <p>{movingChart ? (movingChart.movingLines.length ? `动爻 · ${movingChart.movingLines.join('、')}` : '无动爻') : '此法不取动爻'}</p>
    {changed && <p>变卦 {fullHexagramName(changed)} · 第 {changed.number} 卦 · 上卦 {changed.upper} · 下卦 {changed.lower}</p>}
    <p>{layout.palace.name}宫 · {layout.palace.element} · {layout.palace.stage}</p>
    <table className="turtle-najia-table">
      <thead><tr><th scope="col" className="turtle-najia-position">爻位</th>{movingChart && <th scope="col" className="turtle-najia-value">爻值</th>}<th scope="col">本卦</th>{movingChart && <th scope="col" className="turtle-najia-value">动静</th>}{changed && <th scope="col">变卦</th>}</tr></thead>
      <tbody>{[...chart.lines].reverse().map((line, index) => {
        const natal = layout.lines[5 - index]
        return <tr key={line.position} className={'moving' in line && line.moving ? 'turtle-moving-line' : undefined}>
        <th scope="row">{'moving' in line && line.moving
          ? <button className="turtle-moving-jump" type="button" aria-controls={`${movingId}-${line.position}`}
            onClick={() => setJump({ position: line.position })}>{line.position}</button>
          : line.position}</th>
        {'value' in line && <td>{line.value}</td>}
        <td><YaoLine yang={line.yang} /><span className="turtle-najia-label">{natal.stemBranch}{natal.element} {natal.kin}</span>{natal.role && <strong> {natal.role}</strong>}</td>
        {'moving' in line && <td>{line.moving ? '动' : '静'}</td>}
        {changed && 'changedYang' in line && <td><YaoLine yang={line.changedYang} />{natal.transformed && <span className="turtle-najia-label">{natal.transformed.stemBranch}{natal.transformed.element} {natal.transformed.kin}</span>}</td>}
      </tr>
      })}</tbody>
    </table>
    <ChartExplanation chart={chart} layout={layout} />
    {onRuleGuide && <button type="button" className="text-button compact-button" onClick={() => onRuleGuide('chart-rules')}>排盘规则</button>}
    </div>
    <p className="data-note turtle-result-time">起卦时间 · {formatTurtleRecordTime(record)}{record.timeZone && `（${record.timeZone}）`}</p>
    {(onBack || onReset || onDelete) && <div className="turtle-result-actions">
      {onBack && <button type="button" className="secondary-button turtle-result-secondary" onClick={onBack}>{backLabel}</button>}
      {onReset && <button type="button" className="secondary-button" onClick={onReset}>重新起卦</button>}
      {onDelete && <button type="button" className="secondary-button" onClick={onDelete}>删除此记录</button>}
    </div>}
    </div>
    <Suspense fallback={<p className="result-panel turtle-reading-loading" role="status">正在加载详细解读…</p>}>
      <TurtleCastingReading key={`${record.castAt}:${record.question}:${chart.original.number}:${movingChart?.movingLines.join(',') ?? 'rapid'}`} record={record} movingId={movingId} jump={jump} useSpiritPanel={<UseSpirit record={record} layout={layout} onConfirm={onUseSpirit} onGuide={onRuleGuide && (() => onRuleGuide('yongshen'))} />} />
    </Suspense>
  </section>
}
