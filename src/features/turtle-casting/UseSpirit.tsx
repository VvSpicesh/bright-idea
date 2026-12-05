import { useId } from 'react'
import type { TurtleCastingRecord } from './casting'
import { describeFlyingSpirit, resolveUseSpirit, useSpiritRules, type buildNaJia, type UseSpiritCandidate, type UseSpiritChoice } from './naJia'
import { castingCalendar, describeStrength, missingCastingTime } from './useSpiritCalendar'

type NatalLine = ReturnType<typeof buildNaJia>['lines'][number]

const motionLabel = (line: NatalLine) => line.moving === undefined ? '动静不适用' : line.moving ? '动' : '静'
const lineLabel = (line: UseSpiritCandidate) => [line.position, line.stemBranch + line.element, line.kin, line.flying ? '伏神' : motionLabel(line), line.role].filter(Boolean).join(' · ')

function lineClues(hexagram: number, line: NatalLine) {
  if (hexagram === 9 && line.position === '三爻') {
    return '三爻在下卦乾的最上方，未标世应。若问回款，可先核对己方的交付、验收材料和请款是否齐备。'
  }
  if (hexagram === 9 && line.position === '四爻') {
    return '四爻在上卦巽的起点，标为应。若问回款，可向对方核对是否认可验收、谁有付款权限以及是否已确认付款安排。'
  }
  const role = line.role === '应' ? '应爻可作为核对对方回应的线索。'
    : line.role === '世' ? '世爻可作为核对自己所处条件的线索。'
      : '本爻无世应标记，可结合所问对象对照同类候选。'
  return role
}

function ChoiceAnalysis({ number, line, candidates }: { number: number; line: UseSpiritCandidate; candidates: UseSpiritCandidate[] }) {
  const others = candidates.filter(({ position }) => position !== line.position)
  return <div className="turtle-use-spirit-evidence">
    {!line.flying && <p>{lineClues(number, line)}</p>}
    {!line.flying && <p>{line.moving === undefined ? '动静不适用。' : line.moving
      ? `本爻为动爻，可结合其爻辞${line.transformed ? `与化爻${line.transformed.stemBranch}${line.transformed.element}${line.transformed.kin}` : ''}看变化条件。`
      : '本爻为静爻，可作为当前条件的对照。'}</p>}
    <p>{others.length ? `同类候选对照 · ${others.map((other) => lineLabel(other) + (other.role ? '' : ' · 无世应标记')).join('；')}。` : '本卦只有这一爻属此六亲。'}</p>
    <p>月建和日辰各自作用，吉凶及应期需另有依据。</p>
  </div>
}

export function UseSpirit({ record, layout, onConfirm, onGuide, autoFocus }: {
  autoFocus?: boolean
  record: TurtleCastingRecord
  layout: ReturnType<typeof buildNaJia>
  onConfirm?: (choice: UseSpiritChoice) => void
  onGuide?: () => void
}) {
  const candidateGroup = useId()
  const confirmed = record.useSpirit
  const { suggestion, kin, candidates, selected, missing, needsLine } = resolveUseSpirit(record.question, layout, confirmed)
  const calendar = candidates.length ? castingCalendar(record) : undefined
  const confirmedRule = useSpiritRules.find((rule) => rule.kin === confirmed?.kin)
  const reason = confirmedRule && (suggestion?.kin === confirmedRule.kin
    ? `原问题的对象可归为${confirmedRule.examples}，按取用规则取${confirmedRule.kin}。`
    : `按你确认的对象类别取${confirmedRule.kin}，此类对应${confirmedRule.examples}。`)
  return <section className="turtle-use-spirit turtle-reading-block" aria-label="用神">
    <div className="turtle-use-spirit-heading">
      <h3>用神分析</h3>
      {onGuide && <button className="secondary-button turtle-result-secondary" type="button" onClick={onGuide}>取用规则</button>}
    </div>
    {suggestion && <p>系统建议 · {suggestion.kin}，依据所问对象可归为{suggestion.examples}。</p>}
    {!suggestion && !confirmed && <p>所问对象尚不明确，请按主要对象选择六亲。</p>}
    <p>{confirmed ? `用户已确认 · ${confirmed.kin}${selected ? ` · ${selected.position}` : '（仅类别）'}` : '用户尚未确认用神。'}</p>
    {reason && <p>取类依据 · {reason}</p>}
    {onConfirm && <label>用神类别 <select autoFocus={autoFocus} value={confirmed?.kin ?? ''} onChange={(event) => {
      const nextKin = useSpiritRules.find((rule) => rule.kin === event.target.value)?.kin
      if (nextKin && nextKin !== confirmed?.kin) onConfirm({ kin: nextKin })
    }}>
      <option value="" disabled>请选择</option>
      {useSpiritRules.map((rule) => <option key={rule.kin}>{rule.kin}</option>)}
    </select></label>}
    {missing && <p>{missing}{candidates.length ? '以下是本宫首卦查得的伏神。' : confirmed ? '本宫首卦也无此类爻。' : '选择此类别后可查伏神。'}</p>}
    {candidates.length > 0 && !calendar && <p>{missingCastingTime}</p>}
    {onConfirm && needsLine && <p>请选择用神爻。</p>}
    {kin && candidates.length > 0 && <fieldset className="turtle-use-spirit-candidates">
      <legend>{missing ? '伏神候选' : '本卦候选'}</legend>
      {candidates.map((line) => {
        const isSelected = selected === line
        const flying = describeFlyingSpirit(line)
        return <div key={line.position} className={isSelected ? 'turtle-use-spirit-card is-selected' : 'turtle-use-spirit-card'}>
          <label>{onConfirm && <input type="radio" name={candidateGroup} checked={isSelected} onChange={() => onConfirm({ kin, position: line.position })} />}{lineLabel(line)}</label>
          {flying && <p className="turtle-use-spirit-evidence">{flying}</p>}
          {calendar && <div className="turtle-use-spirit-evidence">
            {describeStrength(calendar, line).map((effect) => <p key={effect}>{effect}</p>)}
          </div>}
          {isSelected && <ChoiceAnalysis number={record.chart.original.number} line={line} candidates={candidates} />}
        </div>
      })}
    </fieldset>}
  </section>
}
