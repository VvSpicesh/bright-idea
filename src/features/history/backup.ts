import { parseRecordEnvelope } from './storage'
import { RECORD_SCHEMA_VERSION, type DivinationRecord, type HistoryRecords, type RecordEnvelope } from './types'

export function exportRecordsJson(
  records: readonly DivinationRecord[],
  turtleRecords: HistoryRecords['turtleRecords'] = [],
  dreamRecords: HistoryRecords['dreamRecords'] = [],
): string {
  const envelope: RecordEnvelope = {
    schemaVersion: RECORD_SCHEMA_VERSION, records,
    ...(turtleRecords.length ? { turtleRecords } : {}),
    ...(dreamRecords.length ? { dreamRecords } : {}),
  }
  return JSON.stringify(envelope, null, 2)
}

export function importRecordsJson(text: string): DivinationRecord[] {
  return [...importRecordBackup(text).records]
}

export function importRecordBackup(text: string): HistoryRecords {
  let value: unknown
  try {
    value = JSON.parse(text) as unknown
  } catch {
    throw new Error('文件不是有效的 JSON')
  }
  const envelope = parseRecordEnvelope(value)
  return { records: envelope.records, turtleRecords: envelope.turtleRecords ?? [], dreamRecords: envelope.dreamRecords ?? [] }
}

export function mergeRecords<T extends { id: string; createdAt: string }>(existing: readonly T[], imported: readonly T[]) {
  const ids = new Set(existing.map((record) => record.id))
  const additions = imported.filter((record) => !ids.has(record.id) && ids.add(record.id))
  return {
    records: [...existing, ...additions].sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    added: additions.length,
    skipped: imported.length - additions.length,
  }
}

export function mergeHistory(existing: HistoryRecords, imported: HistoryRecords) {
  const small = mergeRecords(existing.records, imported.records)
  const ids = new Set(existing.turtleRecords.map((record) => record.id))
  const additions = imported.turtleRecords.filter((record) => !ids.has(record.id) && ids.add(record.id))
  const dreams = mergeRecords(existing.dreamRecords, imported.dreamRecords)
  return {
    history: { records: small.records, turtleRecords: [...existing.turtleRecords, ...additions], dreamRecords: dreams.records },
    added: small.added + additions.length + dreams.added,
    skipped: small.skipped + imported.turtleRecords.length - additions.length + dreams.skipped,
  }
}
