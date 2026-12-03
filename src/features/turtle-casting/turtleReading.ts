import { fullHexagramName, positions, type TurtleCastingRecord } from './casting'
import zhouyi from './zhouyi.json'
import readingNotes from './zhouyiReadingNotes.json'

export const zhouyiSource = 'https://ctext.org/book-of-changes/zh'

export function hexagramText(number: number) {
  return zhouyi.at(number - 1)?.number === number ? zhouyi[number - 1] : undefined
}

export function movingLineText(number: number, position: (typeof positions)[number]) {
  return hexagramText(number)?.lines[positions.indexOf(position)]
}

export const readingScenes = ['通用', '工作', '关系'] as const
export type ReadingScene = (typeof readingScenes)[number]

export function hexagramDetail(number: number) {
  const detail = readingNotes[number - 1]
  return detail?.number === number ? detail : undefined
}

export function lineDetail(number: number, position: (typeof positions)[number]) {
  return hexagramDetail(number)?.lines[positions.indexOf(position)]
}

export function sceneCheck(number: number, scene: ReadingScene) {
  const detail = hexagramDetail(number)
  return scene === '工作' ? detail?.work : scene === '关系' ? detail?.relationship : detail?.watch
}

export function buildTurtleReadingPrompt({ question, input, chart }: TurtleCastingRecord, scene: ReadingScene = '通用') {
  const methods: Record<TurtleCastingRecord['input']['mode'], string> = {
    auto: '自动摇卦 · 三枚逐爻',
    rapid: '自动摇卦 · 六枚速起',
    'rapid-manual': '手动录入 · 六枚速起',
    coins: '手动录入 · 三枚逐爻（铜钱面）',
    values: '手动录入 · 三枚逐爻（爻值）',
    mixed: '手动录入 · 三枚逐爻',
  }
  const format = (hexagram: typeof chart.original) =>
    `${fullHexagramName(hexagram)}（第 ${hexagram.number} 卦，上卦 ${hexagram.upper}，下卦 ${hexagram.lower}）`
  const moving = 'movingLines' in chart ? chart.movingLines : undefined
  const changed = 'changed' in chart ? chart.changed : null
  const lines = [
    '请依据以下已排好的结果，用白话解读。不要重排卦。',
    question ? `原始所问事项：${question}` : '未填写所问事项，请按通用卦义解读。',
    `起卦方式：${methods[input.mode]}`,
    `本卦：${format(chart.original)}`,
    `本卦卦辞原文：${hexagramText(chart.original.number)?.judgment.original ?? '尚未收录'}`,
    `动爻状态：${moving ? moving.join('、') || '无动爻' : '此法不取动爻'}`,
  ]
  if (scene !== '通用') lines.push(`场景参考：${scene}。可核对：${sceneCheck(chart.original.number, scene) ?? '按实际情况核实'}`)
  if (moving) {
    for (const position of moving) {
      lines.push(`${position}爻辞原文：${movingLineText(chart.original.number, position)?.original ?? '尚未收录'}`)
    }
  }
  if (changed) {
    lines.push(`变卦：${format(changed)}`, `变卦卦辞原文：${hexagramText(changed.number)?.judgment.original ?? '尚未收录'}`)
  }
  lines.push('请围绕原问题说明整体处境、主要矛盾和成立条件，保留不确定性。不要编造爻辞或补写缺失原文。若有变卦，请说明翻爻后的变化及其可能性，不把变卦当成确定结局。')
  return lines.join('\n')
}
