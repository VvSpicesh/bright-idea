import { hexagramCatalog, positions, trigramPatterns, type TurtleCastingRecord } from './casting'

export const naJiaTable = {
  乾: { element: '金', inner: ['甲子', '甲寅', '甲辰'], outer: ['壬午', '壬申', '壬戌'] },
  坤: { element: '土', inner: ['乙未', '乙巳', '乙卯'], outer: ['癸丑', '癸亥', '癸酉'] },
  震: { element: '木', inner: ['庚子', '庚寅', '庚辰'], outer: ['庚午', '庚申', '庚戌'] },
  巽: { element: '木', inner: ['辛丑', '辛亥', '辛酉'], outer: ['辛未', '辛巳', '辛卯'] },
  坎: { element: '水', inner: ['戊寅', '戊辰', '戊午'], outer: ['戊申', '戊戌', '戊子'] },
  离: { element: '火', inner: ['己卯', '己丑', '己亥'], outer: ['己酉', '己未', '己巳'] },
  艮: { element: '土', inner: ['丙辰', '丙午', '丙申'], outer: ['丙戌', '丙子', '丙寅'] },
  兑: { element: '金', inner: ['丁巳', '丁卯', '丁丑'], outer: ['丁亥', '丁酉', '丁未'] },
} as const

const elements = ['木', '火', '土', '金', '水'] as const
export type Element = (typeof elements)[number]

type Position = (typeof positions)[number]

export const branchElements: Readonly<Record<string, Element>> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
}

export const kinRelations = [
  ['兄弟', '同我'], ['子孙', '我生'], ['妻财', '我克'], ['官鬼', '克我'], ['父母', '生我'],
] as const
export type Kin = (typeof kinRelations)[number][0]
export type UseSpiritChoice = { kin: Kin; position?: Position }

function bits(lines: readonly boolean[]) {
  return lines.reduce((value, yang, index) => value + (yang ? 2 ** index : 0), 0)
}

export const palaceStages = ['本宫', '一世', '二世', '三世', '四世', '五世', '游魂', '归魂'] as const
export const shiPositions = [6, 1, 2, 3, 4, 5, 4, 3] as const
// From the lower line upward, flip the first five in turn, restore line four,
// then restore the lower trigram for the returning-soul hexagram.
const palaceMasks = [0, 1, 3, 7, 15, 31, 23, 16]
const palaceByPattern = new Map(trigramPatterns.flatMap(({ name, lines }) => {
  const pure = bits([...lines, ...lines])
  return palaceMasks.map((mask, index) => [
    pure ^ mask, { name, element: naJiaTable[name].element, stage: palaceStages[index], shi: shiPositions[index] },
  ] as const)
}))
const catalogByNumber = new Map(hexagramCatalog.map((hexagram) => [hexagram.number, hexagram]))

function stemsAndBranches(number: number) {
  const hexagram = catalogByNumber.get(number)
  if (!hexagram) throw new RangeError('未知卦序')
  return [...naJiaTable[hexagram.lower.name].inner, ...naJiaTable[hexagram.upper.name].outer]
}

export function elementRelation(first: Element, second: Element) {
  return kinRelations[(elements.indexOf(second) - elements.indexOf(first) + 5) % 5]
}

function describe(stemBranch: string, palaceElement: Element) {
  const element = branchElements[stemBranch[1]]
  const [kin] = elementRelation(palaceElement, element)
  return { stemBranch, element, kin }
}

export function buildNaJia(chart: TurtleCastingRecord['chart']) {
  const palace = palaceByPattern.get(bits(chart.lines.map((line) => line.yang)))
  if (!palace) throw new RangeError('未知卦象')
  const ying = (palace.shi + 2) % 6 + 1
  const original = stemsAndBranches(chart.original.number)
  const changed = 'changed' in chart && chart.changed ? stemsAndBranches(chart.changed.number) : undefined
  const lines = chart.lines.map((line, index) => {
    const moving = 'moving' in line ? line.moving : undefined
    const role = index + 1 === palace.shi ? '世' : index + 1 === ying ? '应' : undefined
    return {
      position: line.position, ...describe(original[index], palace.element), role, moving,
      transformed: moving && changed ? describe(changed[index], palace.element) : undefined,
    }
  })
  return { palace, ying, lines }
}

export function findVisibleSpiritCandidates(layout: ReturnType<typeof buildNaJia>, kin: Kin) {
  return layout.lines.filter((line) => line.kin === kin)
}

type NatalLine = ReturnType<typeof buildNaJia>['lines'][number]
export type UseSpiritCandidate = NatalLine & { flying?: NatalLine }

export function findUseSpiritOptions(layout: ReturnType<typeof buildNaJia>, kin: Kin): UseSpiritCandidate[] {
  const visible = findVisibleSpiritCandidates(layout, kin)
  if (visible.length) return visible
  const { name, element } = layout.palace
  const { inner, outer } = naJiaTable[name]
  return [...inner, ...outer].flatMap((stemBranch, index) => {
    const hidden = describe(stemBranch, element)
    if (hidden.kin !== kin) return []
    const flying = layout.lines[index]
    return [{ ...hidden, position: flying.position, flying, moving: undefined, role: undefined, transformed: undefined }]
  })
}

export function describeElementRelation(first: { label: string; element: Element }, second: { label: string; element: Element }) {
  const [firstText, secondText] = [first.label + first.element, second.label + second.element]
  const [, relation] = elementRelation(first.element, second.element)
  switch (relation) {
    case '同我': return `${firstText}与${secondText}同类`
    case '我生': return `${firstText}生${secondText}`
    case '我克': return `${firstText}克${secondText}`
    case '生我': return `${secondText}生${firstText}`
    case '克我': return `${secondText}克${firstText}`
  }
}

export function describeFlyingSpirit(candidate: UseSpiritCandidate) {
  if (!candidate.flying) return undefined
  const { flying } = candidate
  const relation = describeElementRelation({ label: '飞神', element: flying.element }, { label: '伏神', element: candidate.element })
  return `飞神 ${flying.position} ${flying.stemBranch}${flying.element} ${flying.kin} · ${relation}`
}

export function resolveUseSpirit(question: string, layout: ReturnType<typeof buildNaJia>, choice?: UseSpiritChoice) {
  const suggestion = suggestUseSpirit(question)
  const kin = choice?.kin ?? suggestion?.kin
  const candidates: UseSpiritCandidate[] = choice ? findUseSpiritOptions(layout, choice.kin) : kin ? findVisibleSpiritCandidates(layout, kin) : []
  const selected = candidates.find((line) => line.position === choice?.position)
  const missing = kin && (!candidates.length || candidates[0].flying) ? `本卦无${kin}爻。` : undefined
  const needsLine = candidates.length > 0 && !selected
  return { suggestion, kin, candidates, selected, missing, needsLine }
}

export const useSpiritRules = [
  { kin: '父母', examples: '父母、师长或文书契约', match: /父母|母亲|父亲|妈妈|爸爸|师长|导师|文书|合同|契约/ },
  { kin: '兄弟', examples: '兄弟姐妹', match: /兄弟|姐妹|哥哥|弟弟|姐姐|妹妹/ },
  { kin: '子孙', examples: '子女、后辈或六畜', match: /子女|孩子|儿子|女儿|孙子|孙女|六畜|宠物/ },
  { kin: '官鬼', examples: '功名、职位，或妻问丈夫', match: /功名|升职|晋升|职位|丈夫|老公/ },
  { kin: '妻财', examples: '财物、求财，或夫问妻子', match: /求财|收入|财物|货款|回款|利润|妻子|老婆/ },
] as const

export function suggestUseSpirit(question: string) {
  const matches = useSpiritRules.filter(({ match }) => match.test(question))
  return matches.length === 1 ? matches[0] : undefined
}
