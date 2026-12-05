import OpenCC from 'opencc-js/t2cn'
import index from './zhougongIndex.json'

const simplify = OpenCC.Converter({ from: 'tw', to: 'cn' })

export function normalizeImageQuery(value: string) {
  return simplify(value.trim().toLocaleLowerCase())
}

const traditionalAliases: Readonly<Record<string, string>> = {
  发大水: '大水', 发洪水: '大水', 洪水: '大水', 掉牙: '齿自落', 下雨: '逢雨', 蛇吐信: '蛇', 换衣服: '换衣',
}

export function searchTraditionalImages(query: string) {
  const normalized = normalizeImageQuery(query)
  if (!normalized) return []
  const terms = normalized.split(/\s+/).map((term) => traditionalAliases[term] ?? term)
  return index.chapters.flatMap(({ chapter, url, entries }) => entries.flatMap(({ text, keywords }, position) => {
    const imagery = text.split('主', 1)[0]
    const matched = terms.every((term) => [...term].length === 1 ? keywords.includes(term) : imagery.includes(term))
    return matched ? [{ id: `${chapter}-${position}`, text, book: index.book, chapter, url }] : []
  }))
}
