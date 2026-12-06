import { fullHexagramName, positions, turtleMethodLabels, type TurtleCastingRecord } from './casting'
import { buildNaJia, describeFlyingSpirit, resolveUseSpirit } from './naJia'
import { castingCalendar, describeStrength, missingCastingTime } from './useSpiritCalendar'
import zhouyi from './zhouyi.json'
import readingNotes from './zhouyiReadingNotes.json'

export const zhouyiSource = 'https://ctext.org/book-of-changes/zh'

export function hexagramText(number: number) {
  return zhouyi.at(number - 1)?.number === number ? zhouyi[number - 1] : undefined
}

export function movingLineText(number: number, position: (typeof positions)[number]) {
  return hexagramText(number)?.lines[positions.indexOf(position)]
}

export const sceneTopics = {
  通用: {
    整体处境: '梳理当前已经确定的条件和仍待观察的变化。',
    进展与阻碍: '对照已经完成的事、仍卡住的环节和下一步能验证什么。',
    选择与取舍: '比较各选项的收益、代价与可逆性，确认不能同时满足的条件。',
  },
  工作: {
    整体走势: '核对现有职责、资源和近期目标，看看哪项条件会影响进展。',
    工作变动: '核对变动的原因、书面条件和交接安排。',
    发展机会: '核对机会的门槛、决策人和已有成果是否符合要求。',
    职场关系: '确认职责边界、反馈渠道和需要协调的事项。',
  },
  财务: {
    整体财运: '对照已知收入、必要支出和期末可能留下的结余。',
    收入与进账: '围绕原问题中的收入项目，确认金额依据、支付条件和实际进账时间。',
    支出与积蓄: '区分必要支出和可调整支出，再核对每期能留下的余额。',
    借贷与回款: '围绕已提及的款项，核对金额、约定节点及对方确认的付款安排。',
    投资与风险: '仅核对已提到的计划，确认投入上限、退出条件和可承受损失。',
  },
  关系: {
    整体关系: '梳理双方已有共识、尚不明确的期待和各自边界。',
    关系发展: '观察双方对下一步是否有一致意愿，并核对已经采取的行动。',
    沟通与冲突: '区分事实与各自理解，确认当前最需要澄清的分歧。',
    关系修复: '核对双方是否愿意承担相应责任，以及约定有没有落实。',
  },
  学业: {
    整体学业: '核对当前水平、学习目标和可用时间。',
    学习过程: '结合练习反馈找出薄弱环节，核对投入和掌握程度。',
    考试与结果: '核对考试范围、准备进度及结果公布条件。',
    升学与选择: '核对申请条件、截止日期和各方向的实际取舍。',
  },
  出行: {
    整体出行: '核对行程目标、时间窗口和已确定的限制。',
    准备与安排: '核对证件、路线衔接以及出发前要完成的准备。',
    途中变化: '核对可调整路线、替代安排和变更成本。',
    行程结果: '核对抵达及办理条件，确认行程目标是否达成。',
  },
  '寻物／寻人': {
    寻物: '先从原问题确认物品、最后一次确认的位置和时间，再核对经手人、移动路线及可能遗漏的查找线索。未提供的细节标为待核对。',
    寻人: '先从原问题确认要联系的对象，核对最后联系时间、已知行程和能核实消息的人。只记录有来源的线索，未确认的信息单独列出。',
  },
} as const
export type ReadingScene = keyof typeof sceneTopics
export const readingScenes = Object.keys(sceneTopics) as ReadingScene[]

export function sceneTopicOptions(scene: ReadingScene) {
  return Object.entries(sceneTopics[scene])
}

const legacyTopics: Partial<Record<ReadingScene, Readonly<Record<string, string>>>> = {
  通用: { 做决定: '选择与取舍' },
  工作: { 求职转岗: '工作变动', 项目进度: '整体走势', 升职考核: '发展机会', 合同审批: '整体走势' },
  财务: { 工资年终奖: '收入与进账', 报销: '收入与进账', 回款: '借贷与回款', 支出储蓄: '支出与积蓄' },
  关系: { 沟通分歧: '沟通与冲突', 合作边界: '整体关系' },
  学业: { 备考复习: '考试与结果', 申请与论文: '升学与选择' },
  出行: { 行程安排: '准备与安排', 差旅变更: '途中变化' },
}

export function sceneTopicCheck(scene: ReadingScene, topic?: string) {
  const options = sceneTopicOptions(scene)
  const name = topic && (legacyTopics[scene]?.[topic] ?? topic)
  return options.find(([option]) => option === name) ?? options[0]
}

export const searchScene: ReadingScene = '寻物／寻人'

const lossOfContact = /失联|失踪|下落不明|走失|联系不上|联络不上|无法联系|找不到人|联系不到|电话(?:打不通|不通)|失去联系|安全风险|人身危险|可能遇险|担心.{0,8}(?:安危|安全)|有危险/

export function defaultSearchTopic(question: string) {
  return lossOfContact.test(question) || /寻人|找人|找.{0,5}(?:家人|亲人|孩子|朋友)/.test(question) ? '寻人' : '寻物'
}

export function searchSceneReference(question: string, topic: string) {
  const person = topic === '寻人'
  return {
    chartNote: person
      ? '卦象仅供传统解读参考，不用来判断具体去向或安危。'
      : '卦象只供整理查找思路，物品位置以实际找到或可核实的线索为准。',
    safety: person && lossOfContact.test(question)
      ? '如有现实失联或安全风险，请及时联系可能知情的亲友及当地警方。'
      : undefined,
  }
}

export function financeQuestionCheck(scene: ReadingScene, question: string) {
  if (scene !== '财务') return undefined
  if (/年终奖/.test(question)) return '年终奖：核对实际适用的发放条件、考核结果和发放安排。'
  if (/报销/.test(question)) return '报销：核对凭证、审批进度和款项是否到账。'
  if (/工资|薪资/.test(question)) return '工资：核对约定金额、发薪日和实际到账记录。'
  if (/存[下钱款]|存得下|攒|储蓄|积蓄|结余|省钱/.test(question)) {
    return '存钱：先用实际进账减去必要支出，再核对可调整支出和能稳定留下的余额。'
  }
}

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

export function buildTurtleReadingPrompt(record: TurtleCastingRecord, scene: ReadingScene = '通用', topic?: string) {
  return buildTurtleInput(record, scene, topic, false)
}

export function buildTurtleAiContext(record: TurtleCastingRecord, scene: ReadingScene, topic?: string) {
  return buildTurtleInput(record, scene, topic, true)
}

function buildTurtleInput(record: TurtleCastingRecord, scene: ReadingScene, topic: string | undefined, forAi: boolean) {
  const { question, input, chart, useSpirit } = record
  const format = (hexagram: typeof chart.original) =>
    `${fullHexagramName(hexagram)}（第 ${hexagram.number} 卦，上卦 ${hexagram.upper}，下卦 ${hexagram.lower}）`
  const moving = 'movingLines' in chart ? chart.movingLines : undefined
  const changed = 'changed' in chart ? chart.changed : null
  const lines = [
    ...(!forAi ? ['请依据以下已排好的结果，用白话解读。不要重排卦。'] : []),
    question ? `原始所问事项：${question}` : forAi ? '原始所问事项：未提供' : '未填写所问事项，请按通用卦义解读。',
    ...(!forAi ? [`起卦方式：${turtleMethodLabels[input.mode]}`] : []),
    `本卦：${format(chart.original)}`,
    `本卦卦辞原文：${hexagramText(chart.original.number)?.judgment.original ?? '尚未收录'}`,
    `动爻状态：${moving ? moving.join('、') || '无动爻' : '此法不取动爻'}`,
  ]
  const layout = buildNaJia(chart)
  const { palace, lines: natalLines } = layout
  lines.push(`纳甲：${palace.name}宫属${palace.element}，${palace.stage}。`)
  for (const line of natalLines) {
    const changed = line.transformed
    lines.push(`${line.position}：${line.stemBranch}${line.element} ${line.kin}${line.role ?? ''}${changed ? `，动化${changed.stemBranch}${changed.element} ${changed.kin}` : ''}`)
  }
  const { suggestion, candidates, selected, missing, needsLine } = resolveUseSpirit(question, layout, useSpirit)
  if (suggestion) lines.push(`系统用神建议（未自动确认）：${suggestion.kin}，依据所问对象可归为${suggestion.examples}。`)
  lines.push(useSpirit ? `用户已确认用神：${useSpirit.kin}${selected ? ` · ${selected.position}${selected.flying ? '（伏神）' : ''}` : '（仅确认类别）'}。` : '用户尚未确认用神。')
  if (missing) lines.push(missing)
  if (needsLine && !forAi) lines.push('请选择用神爻。')
  if (candidates.length) {
    const calendar = castingCalendar(record)
    if (!calendar && !forAi) lines.push(missingCastingTime)
    for (const candidate of candidates) {
      const label = candidate === selected ? '已确认用神爻' : '候选爻'
      lines.push(`${label}：${candidate.position} ${candidate.stemBranch}${candidate.element} ${candidate.kin}${candidate.flying ? '（伏神）' : ''}。`)
      const flying = describeFlyingSpirit(candidate)
      if (flying) lines.push(flying)
      if (calendar) lines.push(...describeStrength(calendar, candidate))
    }
  }
  if (!forAi) lines.push('月建、日辰作用分别列出。请保留相反依据，勿自行合成分数、自动取用神、定吉凶或应期。')
  const search = scene === searchScene
  const [topicName, topicCheck] = sceneTopicCheck(scene, topic ?? (search ? defaultSearchTopic(question) : undefined))
  if (forAi) {
    lines.push(`场景参考：${scene} / ${topicName}`)
    if (search) {
      const { safety } = searchSceneReference(question, topicName)
      if (safety) lines.push(`现实安全提醒：${safety}`)
    }
  } else if (search) {
    const { chartNote, safety } = searchSceneReference(question, topicName)
    lines.push(`场景参考：${scene} / ${topicName}`, `已知事实与待核对线索：${topicCheck}`, `卦象提示：${chartNote}`)
    if (safety) lines.push(`现实安全提醒：${safety} 请把这条提醒放在解读之前。`)
    lines.push('将用户已明确的信息、待核实线索和卦象提示分开写。保持原问题原文，缺少的信息不要补造。')
  } else {
    lines.push(`场景参考：${scene} / ${topicName}。可核对：${topicCheck}`)
    lines.push(`本卦场景观察：${sceneCheck(chart.original.number, scene) ?? '按实际情况核实'}`)
  }
  const questionCheck = financeQuestionCheck(scene, question)
  if (questionCheck && !forAi) lines.push(`原问题核对点：${questionCheck}`)
  if (!forAi) lines.push('由原问题和用户明确补充的信息决定具体讨论事项。场景与解读重点只调整分析角度，用神取类以原问题的对象为依据。仅在用户明确提及工资、年终奖、报销、副业、债务等事项时讨论该事项。')
  if (moving) {
    for (const position of moving) {
      lines.push(`${position}爻辞原文：${movingLineText(chart.original.number, position)?.original ?? '尚未收录'}`)
    }
  }
  if (changed) {
    lines.push(`变卦：${format(changed)}`, `变卦卦辞原文：${hexagramText(changed.number)?.judgment.original ?? '尚未收录'}`)
  }
  if (!forAi) lines.push('请围绕原问题说明整体处境、主要矛盾和成立条件，保留不确定性。不要编造爻辞或补写缺失原文。若有变卦，请说明翻爻后的变化及其可能性，不把变卦当成确定结局。')
  return lines.join('\n')
}
