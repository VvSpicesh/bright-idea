import { isLineValue, positions, type TurtleCastingHistoryEntry } from '../turtle-casting/casting'

import { buildNaJia, findUseSpiritOptions, kinRelations } from '../turtle-casting/naJia'

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const isDate = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
const isFace = (value: unknown) => value === 'front' || value === 'back'
const isToss = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(isFace)
const isValue = (value: unknown) => typeof value === 'number' && isLineValue(value)
const isSix = (value: unknown, validate: (item: unknown) => boolean) =>
  Array.isArray(value) && value.length === positions.length && value.every(validate)

function isMapping(value: unknown) {
  return isObject(value) && ((value.front === 2 && value.back === 3) || (value.front === 3 && value.back === 2))
}

function isHexagram(value: unknown) {
  return isObject(value) && typeof value.number === 'number' && Number.isInteger(value.number) && value.number >= 1 && value.number <= 64
    && typeof value.name === 'string' && typeof value.upper === 'string' && typeof value.lower === 'string'
}

function isInput(value: Record<string, unknown>) {
  switch (value.mode) {
    case 'rapid':
    case 'rapid-manual':
      return value.moving === 'not-applicable' && isSix(value.faces, isFace)
    case 'values':
      return isSix(value.values, isValue)
    case 'coins':
    case 'auto':
      return isMapping(value.mapping) && isSix(value.tosses, isToss)
    case 'mixed':
      return isMapping(value.mapping) && isSix(value.lines, (line) => isValue(line) || isToss(line))
    default:
      return false
  }
}

function isChart(value: Record<string, unknown>, rapid: boolean) {
  if (!isHexagram(value.original) || !Array.isArray(value.lines) || value.lines.length !== positions.length) return false
  const moving: string[] = []
  for (const [index, line] of value.lines.entries()) {
    if (!isObject(line) || line.position !== positions[index] || typeof line.yang !== 'boolean') return false
    if (rapid) continue
    if (!isValue(line.value) || typeof line.moving !== 'boolean' || typeof line.changedYang !== 'boolean') return false
    if (line.moving) moving.push(positions[index])
  }
  return rapid
    ? value.moving === 'not-applicable' && !('movingLines' in value) && !('changed' in value)
    : Array.isArray(value.movingLines) && value.movingLines.length === moving.length
      && value.movingLines.every((position, index) => position === moving[index])
      && (moving.length ? isHexagram(value.changed) : value.changed === null)
}

export function isTurtleCastingHistoryEntry(value: unknown): value is TurtleCastingHistoryEntry {
  if (!isObject(value) || value.kind !== 'turtle-casting' || value.version !== 1
    || typeof value.id !== 'string' || !value.id || !isDate(value.savedAt) || (value.castAt !== undefined && typeof value.castAt !== 'string')
    || typeof value.question !== 'string' || (value.timeZone !== undefined && typeof value.timeZone !== 'string')
    || !isObject(value.input) || !isInput(value.input) || !isObject(value.chart)) return false
  const keys = ['kind', 'version', 'id', 'savedAt', 'castAt', 'question', 'timeZone', 'input', 'chart', 'interpretation', 'useSpirit']
  if (!Object.keys(value).every((key) => keys.includes(key))
    || !isChart(value.chart, value.input.mode === 'rapid' || value.input.mode === 'rapid-manual')) return false
  const choice = value.useSpirit
  if (choice === undefined) return true
  if (!isObject(choice) || !Object.keys(choice).every((key) => key === 'kin' || key === 'position')) return false
  const kin = kinRelations.find(([kin]) => kin === choice.kin)?.[0]
  return !!kin && (choice.position === undefined || findUseSpiritOptions(
    buildNaJia(value.chart as TurtleCastingHistoryEntry['chart']), kin,
  ).some(({ position }) => position === choice.position))
}
