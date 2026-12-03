import { lazy, Suspense } from 'react'
import { fullHexagramName, type TurtleCastingRecord } from './casting'
import { YaoLine } from './YaoDiagram'

const TurtleCastingReading = lazy(() => import('./TurtleCastingReading'))

export function TurtleCastingResult({ record, onBack, onReset, onDelete, backLabel = '返回起卦' }: { record: TurtleCastingRecord; onBack?: () => void; onReset?: () => void; onDelete?: () => void; backLabel?: string }) {
  const { chart } = record
  const movingChart = 'movingLines' in chart ? chart : undefined
  const changed = movingChart?.changed
  return <section className="turtle-result" aria-live="polite">
    <div className="result-panel turtle-result-chart">
    <h2>本卦 {fullHexagramName(chart.original)}</h2>
    <p>第 {chart.original.number} 卦 · 上卦 {chart.original.upper} · 下卦 {chart.original.lower}</p>
    <p>{movingChart ? (movingChart.movingLines.length ? `动爻 · ${movingChart.movingLines.join('、')}` : '无动爻') : '此法不取动爻'}</p>
    {changed && <p>变卦 {fullHexagramName(changed)} · 第 {changed.number} 卦 · 上卦 {changed.upper} · 下卦 {changed.lower}</p>}
    <table>
      <thead><tr><th scope="col">爻位</th>{movingChart && <th scope="col">爻值</th>}<th scope="col">本卦</th>{movingChart && <th scope="col">动静</th>}{changed && <th scope="col">变卦</th>}</tr></thead>
      <tbody>{[...chart.lines].reverse().map((line) => <tr key={line.position} className={'moving' in line && line.moving ? 'turtle-moving-line' : undefined}>
        <th scope="row">{line.position}</th>
        {'value' in line && <td>{line.value}</td>}
        <td><YaoLine yang={line.yang} /></td>
        {'moving' in line && <td>{line.moving ? '动' : '静'}</td>}
        {changed && 'changedYang' in line && <td><YaoLine yang={line.changedYang} /></td>}
      </tr>)}</tbody>
    </table>
    {(onBack || onReset || onDelete) && <div className="turtle-result-actions">
      {onBack && <button type="button" className="secondary-button" onClick={onBack}>{backLabel}</button>}
      {onReset && <button type="button" className="secondary-button" onClick={onReset}>重新起卦</button>}
      {onDelete && <button type="button" className="secondary-button" onClick={onDelete}>删除此记录</button>}
    </div>}
    </div>
    <Suspense fallback={<p className="result-panel turtle-reading-loading" role="status">正在加载详细解读…</p>}>
      <TurtleCastingReading key={`${record.castAt}:${record.question}:${chart.original.number}:${movingChart?.movingLines.join(',') ?? 'rapid'}`} record={record} />
    </Suspense>
  </section>
}
