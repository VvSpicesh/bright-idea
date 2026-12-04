import type { UseSpiritChoice } from './naJia'

export type LineValue = 6 | 7 | 8 | 9
export type CoinFace = 'front' | 'back'
type CoinMapping = { front: 2; back: 3 } | { front: 3; back: 2 }

export const coinMappings = {
  frontThree: { front: 3, back: 2 },
  frontTwo: { front: 2, back: 3 },
} as const

export const defaultCoinMapping = 'frontTwo' as const

export const positions = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'] as const

export type CoinToss = readonly [CoinFace, CoinFace, CoinFace]

export function shakeCoins(): CoinToss {
  const bytes = crypto.getRandomValues(new Uint8Array(3))
  return [bytes[0] % 2 ? 'front' : 'back', bytes[1] % 2 ? 'front' : 'back', bytes[2] % 2 ? 'front' : 'back']
}

export function shakeSixCoins(): CoinFace[] {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte % 2 ? 'front' : 'back')
}

export function coinsToLine(coins: CoinToss, mapping: CoinMapping): LineValue {
  return (mapping[coins[0]] + mapping[coins[1]] + mapping[coins[2]]) as LineValue
}

const trigrams = ['乾', '兑', '离', '震', '巽', '坎', '艮', '坤'] as const
// Each pattern reads from the bottom line to the top line.
const patterns = ['111', '110', '101', '100', '011', '010', '001', '000']
const trigramImages = ['天', '泽', '火', '雷', '风', '水', '山', '地'] as const
export const trigramPatterns = trigrams.map((name, index) => ({
  name,
  image: trigramImages[index],
  lines: [...patterns[index]].map((line) => line === '1'),
}))
export const hexagramNames = '乾 坤 屯 蒙 需 讼 师 比 小畜 履 泰 否 同人 大有 谦 豫 随 蛊 临 观 噬嗑 贲 剥 复 无妄 大畜 颐 大过 坎 离 咸 恒 遁 大壮 晋 明夷 家人 睽 蹇 解 损 益 夬 姤 萃 升 困 井 革 鼎 震 艮 渐 归妹 丰 旅 巽 兑 涣 节 中孚 小过 既济 未济'.split(' ')
// Received Zhouyi sequence, indexed by upper trigram then lower trigram.
const numbers = [
  [1, 10, 13, 25, 44, 6, 33, 12],
  [43, 58, 49, 17, 28, 47, 31, 45],
  [14, 38, 30, 21, 50, 64, 56, 35],
  [34, 54, 55, 51, 32, 40, 62, 16],
  [9, 61, 37, 42, 57, 59, 53, 20],
  [5, 60, 63, 3, 48, 29, 39, 8],
  [26, 41, 22, 27, 18, 4, 52, 23],
  [11, 19, 36, 24, 46, 7, 15, 2],
]

export const hexagramCatalog = numbers.flatMap((row, upperIndex) => row.map((number, lowerIndex) => {
  const upper = trigramPatterns[upperIndex]
  const lower = trigramPatterns[lowerIndex]
  const name = hexagramNames[number - 1]
  return {
    number,
    upper,
    lower,
    fullName: upperIndex === lowerIndex ? `${name}为${upper.image}` : `${upper.image}${lower.image}${name}`,
  }
})).sort((first, second) => first.number - second.number)

export function fullHexagramName({ number, name }: { number: number; name: string }): string {
  return hexagramCatalog[number - 1]?.fullName ?? name
}

function identify(yang: readonly boolean[]) {
  const pattern = yang.map(Number).join('')
  const lower = patterns.indexOf(pattern.slice(0, 3))
  const upper = patterns.indexOf(pattern.slice(3))
  const number = numbers[upper][lower]
  return { number, name: hexagramNames[number - 1], lower: trigrams[lower], upper: trigrams[upper] }
}

export function isLineValue(value: number): value is LineValue {
  return value === 6 || value === 7 || value === 8 || value === 9
}

export function parseLineBatch(input: string): { values: LineValue[] } | { error: string } {
  const text = input.trim()
  if (!text) return { error: '第 1 爻缺少爻值。请输入六个 6～9 的整数。' }
  const tokens = text.split(/\s*[,，、]\s*|\s+/u)
  const values: LineValue[] = []
  for (const [index, token] of tokens.entries()) {
    if (index >= positions.length) return { error: '第 7 项多余。请输入恰好六个爻值。' }
    const value = Number(token)
    if (!/^[6-9]$/.test(token) || !isLineValue(value)) {
      return { error: `第 ${index + 1} 项（${positions[index]}）须为 6、7、8 或 9。` }
    }
    values.push(value)
  }
  if (values.length !== positions.length) {
    return { error: `缺少第 ${values.length + 1} 项（${positions[values.length]}）。请输入恰好六个爻值。` }
  }
  return { values }
}

export function lineTraits(value: LineValue) {
  return { yang: value === 7 || value === 9, moving: value === 6 || value === 9 }
}

export function castHexagram(values: readonly LineValue[]) {
  if (values.length !== 6 || Array.from(values).some((value) => !isLineValue(value))) {
    throw new Error('请输入六个有效爻值。')
  }
  const lines = values.map((value, index) => {
    const { yang, moving } = lineTraits(value)
    return { position: positions[index], value, yang, moving, changedYang: moving ? !yang : yang }
  })
  const movingLines = lines.filter((line) => line.moving).map((line) => line.position)
  return {
    lines,
    movingLines,
    original: identify(lines.map((line) => line.yang)),
    changed: movingLines.length ? identify(lines.map((line) => line.changedYang)) : null,
  }
}

export function rapidFaceIsYang(face: CoinFace) {
  return face === 'back'
}

export function castRapidHexagram(faces: readonly CoinFace[]) {
  if (faces.length !== 6 || Array.from(faces).some((face) => face !== 'front' && face !== 'back')) {
    throw new Error('请输入六枚有效铜钱。')
  }
  const lines = faces.map((face, index) => ({ position: positions[index], yang: rapidFaceIsYang(face) }))
  return { original: identify(lines.map((line) => line.yang)), lines, moving: 'not-applicable' as const }
}

export interface TurtleCastingRecord {
  version: 1
  kind: 'turtle-casting'
  question: string
  castAt?: string
  timeZone?: string
  input: { mode: 'values'; values: readonly LineValue[] }
    | { mode: 'mixed'; mapping: CoinMapping; lines: readonly (LineValue | CoinToss)[] }
    | { mode: 'coins' | 'auto'; mapping: CoinMapping; tosses: readonly CoinToss[] }
    | { mode: 'rapid' | 'rapid-manual'; faces: readonly CoinFace[]; moving: 'not-applicable' }
  chart: ReturnType<typeof castHexagram> | ReturnType<typeof castRapidHexagram>
  useSpirit?: UseSpiritChoice
  interpretation?: { text: string }
}

export type TurtleCastingHistoryEntry = TurtleCastingRecord & { id: string; savedAt: string }

export function turtleRecordTimestamp({ castAt, savedAt }: TurtleCastingHistoryEntry) {
  const timestamp = Date.parse(castAt ?? '')
  return Number.isFinite(timestamp) ? timestamp : Date.parse(savedAt)
}

export const turtleMethodLabels: Record<TurtleCastingRecord['input']['mode'], string> = {
  auto: '自动摇卦 · 三枚逐爻',
  rapid: '自动摇卦 · 六枚速起',
  'rapid-manual': '手动录入 · 六枚速起',
  coins: '手动录入 · 三枚逐爻（铜钱面）',
  values: '手动录入 · 三枚逐爻（爻值）',
  mixed: '手动录入 · 三枚逐爻',
}

export function formatTurtleRecordTime({ castAt, timeZone }: TurtleCastingRecord) {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false } as const
  const date = new Date(castAt ?? '')
  if (!Number.isFinite(date.getTime())) return '起卦时间未记录'
  if (!timeZone) return new Intl.DateTimeFormat('zh-CN', { ...options, timeZone: 'UTC' }).format(date) + ' UTC'
  try {
    return new Intl.DateTimeFormat('zh-CN', { ...options, timeZone }).format(date)
  } catch {
    return new Intl.DateTimeFormat('zh-CN', { ...options, timeZone: 'UTC' }).format(date) + ' UTC'
  }
}
