import { normalizeImageQuery } from './traditionalImageSearch'
import type { generateDreamReading } from './generateDreamReading'

export interface DreamDraft {
  readonly dream: string
  readonly feeling: string
}

export interface DreamRecord extends DreamDraft {
  readonly id: string
  readonly createdAt: string
  readonly reading?: ReturnType<typeof generateDreamReading>
}

export const dreamImages = [
  { name: '洪水', aliases: ['发大水', '发洪水', '大水', '水灾', '洪涝'], hint: '突然涌进屋里的水可能让人想到日常边界被打破或事情一下子涌来。', context: '站在高处看水，可以对照自己是安全旁观还是想帮忙；最后水退了，可以留意事情是否平息，以及退水后还留下什么。' },
  { name: '蛇吐信', aliases: ['蛇吐芯', '蛇吐信子', '蛇吐舌头'], hint: '蛇靠近并吐信，可能让人想到对陌生动静的警觉。', context: '隔着玻璃观察，和蛇贴近身体时感到紧张，是不同的情境。也可以只是梦重现了熟悉的动物动作。' },
  { name: '蛇', aliases: ['小蛇', '大蛇', '蟒蛇'], hint: '可能涉及对陌生事物的警惕，也可能只是对这种动物好奇。', context: '蛇静止、绕开你或追近你时，可分别观察距离以及你是否觉得受到威胁。' },
  { name: '下雨', aliases: ['降雨', '淋雨', '暴雨', '毛毛雨'], hint: '可能让人想到行程受干扰、需要遮蔽，或一段安静的停顿。', context: '屋里听雨与在雨中赶路时的感受不同；有伞、找不到遮挡也值得区分。' },
  { name: '掉牙', aliases: ['牙掉了', '掉了牙', '牙齿脱落', '掉牙齿'], hint: '可能关联对身体变化、说话或外在形象的留意。', context: '无痛松脱、咬东西时折断、掉牙后想遮住嘴，分别可对照失去控制、身体感觉或在意他人目光。' },
  { name: '被追赶', aliases: ['被追', '有人追我', '被人追', '被追逐'], hint: '可能关联被催促、想拉开距离，或与某件事正面相遇。', context: '知道追你的是谁、始终看不到对方、最后停下来交谈，会给出不同线索。' },
  { name: '考试', aliases: ['考场', '考卷', '做试卷', '参加考试'], hint: '可能关联对准备程度、规则和别人如何评价结果的关注。', context: '等着开考、找不到考场、会答题但时间不够，应分别对照准备、定位和时间压力。' },
  { name: '飞起来', aliases: ['飞翔', '飞上天', '在空中飞', '腾空'], hint: '可能关联自由行动、获得新视角，或担心失去控制。', context: '自行起飞和被风卷起不同；能平稳落地也与一直担心坠落不同。' },
  { name: '陌生人', aliases: ['不认识的人', '陌生面孔'], hint: '可能关联未知的关系、外界帮助或对自己尚不熟悉的一面。', context: '陌生人主动指路、只是擦肩而过或闯进私人空间时，可分别观察信任、距离和边界。' },
  { name: '家', aliases: ['老家', '家里', '回家', '旧居'], hint: '可能关联归属、熟悉的生活秩序或家庭角色。', context: '回到熟悉房间和发现家中布局完全变了，可能分别提示安定感或对变化的留意。' },
  { name: '学校', aliases: ['全校', '校园', '教室', '上学'], hint: '可能关联学习、集体生活或熟悉的规则。', context: '留意学校是需要保护的地方，还是带来考核或压力的场所。' },
  { name: '朋友', aliases: ['好朋友', '好友', '挚友', '朋友们'], hint: '可能关联信任、归属感或有人并肩的体验。', context: '看朋友是在协助、同行，还是彼此意见不同。' },
  { name: '躲避', aliases: ['逃过一劫', '逃脱', '躲藏', '避开', '避险'], hint: '可能关联寻找安全、拉开距离或等待时机。', context: '核对在躲什么、如何脱身，以及脱身后是否继续行动。' },
  { name: '救人', aliases: ['解救', '救援', '救下', '救出', '救了', '拯救'], hint: '可能关联承担责任、帮助别人或恢复主动。', context: '留意是自愿伸手、不得不承担，还是和别人协作完成。' },
  { name: '旅行', aliases: ['旅游', '出游', '旅途'], hint: '可能关联新环境、暂时脱离日常或和同行者的关系。', context: '看旅途是期待中的体验，还是受行程、家人或同伴牵制。' },
  { name: '换衣服', aliases: ['换衣', '更衣', '换装', '换穿'], hint: '可能关联角色转换、如何呈现自己或隐私边界。', context: '留意是自主换装还是被迫匆忙换衣，以及是否有合适的私人空间。' },
  { name: '露背', aliases: ['露出后背', '露出了整个后背', '露出整个后背', '露出了后背', '裸背', '背部暴露', '衣不蔽体'], event: '在公共场合暴露', hint: '可能关联被看见时的脆弱、尴尬或对边界的在意。', context: '公开场合和独处时的露背含义可能不同，要看是否出于自愿及当时的感受。' },
  { name: '被遮挡', aliases: ['帮我挡着', '帮我挡住', '替我遮挡', '帮忙遮挡', '围着保护'], event: '有人帮忙遮挡', hint: '可能关联得到保护、被接纳，或需要别人帮忙守住边界。', context: '留意帮助带来的是安心、感激，还是依旧觉得自己被围观。' },
  { name: '旧识', aliases: ['以前交往过的人', '以前认识的人', '前任', '旧友'], hint: '可能让旧关系中的感受或旧标准进入现在的场景。', context: '可以核对梦里的反应是否和现实记忆相符，也可能只是梦借用了一张熟悉的脸。' },
  { name: '被评价', aliases: ['说我变丑了', '说我变丑', '被批评', '被议论', '被指责', '外貌评价'], event: '被人评价', hint: '可能碰到对外界评价、外貌标准或自我价值的敏感。', context: '看评价来自谁、是否出乎意料，以及当时更在意内容还是对方的态度。' },
  { name: '聚餐', aliases: ['一起吃饭', '吃饭', '饭局', '聚会'], hint: '可能关联群体归属、社交期待或对他人看法的留意。', context: '比较梦里是放松相聚，还是觉得需要维持某种表现。' },
  { name: '找不到路', aliases: ['迷路', '走错路', '迷失方向'], hint: '可能关联不确定感、缺少参照或正在作选择。', context: '留意是在独自找路、询问他人，还是终于发现了出口。' },
  { name: '水', aliases: ['海水', '河水', '潮水'], hint: '可能让人联想到情绪的流动，也可能只是实际经历的残留。', context: '平静的水面、游泳和被水冲走是不同情境，需分开理解。' },
] as const

export type DreamImage = (typeof dreamImages)[number]

const traditionalSources: Partial<Record<DreamImage['name'], { chapter: string; anchor: string; exact: boolean }>> = {
  洪水: { chapter: '水火盗贼灯烛', anchor: '水火盜賊燈燭', exact: false },
  蛇: { chapter: '龙蛇禽兽等类', anchor: '龍蛇禽獸等類', exact: true },
  蛇吐信: { chapter: '龙蛇禽兽等类', anchor: '龍蛇禽獸等類', exact: false },
  换衣服: { chapter: '冠带衣服鞋袜', anchor: '冠帶衣服鞋襪', exact: true },
  掉牙: { chapter: '身体面目齿发', anchor: '身體面目齒髮', exact: true },
}

export function traditionalDreamSource(name: DreamImage['name']) {
  const source = traditionalSources[name]
  if (!source) return undefined
  return {
    book: '周公解梦', chapter: source.chapter,
    label: source.exact ? '查看原文' : '查看相关章节',
    url: `https://zh.wikisource.org/zh-hans/周公解夢#${encodeURIComponent(source.anchor)}`,
  }
}

function terms(image: DreamImage): readonly string[] {
  return [image.name, ...image.aliases]
}

export function searchDreamImages(query: string) {
  const keywords = normalizeImageQuery(query).split(/\s+/).filter(Boolean)
  if (!keywords.length) return { direct: [], related: [] }
  const direct = dreamImages.filter((image) => keywords.every((keyword) =>
    terms(image).some((term) => term.toLocaleLowerCase() === keyword)))
  const related = direct.length ? [] : dreamImages.filter((image) => keywords.every((keyword) =>
    terms(image).some((term) => term.toLocaleLowerCase().includes(keyword))))
  return { direct, related }
}

function matchDreamImages(dream: string) {
  return dreamImages.flatMap((image) => {
    const hits = terms(image).flatMap((term) => {
      const index = dream.indexOf(term)
      return index < 0 ? [] : [{ term, index }]
    }).sort((a, b) => a.index - b.index || b.term.length - a.term.length)
    return hits.length ? [{ image, ...hits[0] }] : []
  }).sort((a, b) => a.index - b.index)
}

export function analyzeDream({ dream, feeling }: DreamDraft) {
  const images = matchDreamImages(dream)
  const events = images.map(({ image }) => {
    if (image.name === '被评价' && images.some(({ image: match }) => match.name === '旧识')) return '被过去认识的人评价'
    if ('event' in image) {
      return image.name === '露背' && !/公共|大厅|当众|众人/.test(dream) ? '露背或身体被看见' : image.event
    }
    return image.name
  })
  const reportedFeeling = feeling.trim()
  const emotionalEvents = events.filter((event) => /暴露|被看见|遮挡|评价/.test(event))
  const thread = [...emotionalEvents, ...(reportedFeeling ? [`醒后${reportedFeeling}`] : [])].join(' → ')
  const names = images.map(({ image }) => image.name)
  const reflections: string[] = []
  if (names.includes('露背') && names.includes('被遮挡')) {
    reflections.push('露背和有人帮忙遮挡放在一起，可以从隐私边界与获得支持两方面回看：哪一刻让你觉得被看见，帮助有没有改变那种感受？')
  }
  if (names.includes('旧识') && names.includes('被评价')) {
    reflections.push('旧识的评价也提供了另一种读法：醒后的不适可能更多来自那句话本身、熟人说这话的方式，或旧关系唤起的感受。')
  }
  if (!reflections.length) reflections.push(...images.slice(0, 2).map(({ image }) => `${image.name}：${image.hint} ${image.context}`))
  return { images, events, thread, reflections }
}

export function buildDreamPrompt(draft: DreamDraft) {
  const { images, events, thread } = analyzeDream(draft)
  return [
    '请按「关键情节 → 情绪变化 → 整体解读」分析这场梦，结合完整上下文，不逐条套梦书。',
    '梦境原文：', draft.dream,
    `醒来后的感受（用户选填）：${draft.feeling.trim() ? draft.feeling : '未提供'}`,
    `本地词库命中：${images.length ? images.map(({ image, term }) => `${image.name}（原文：${term}）：${image.hint} ${image.context}`).join('\n') : '无命中，仍请依据原文解读。'}`,
    events.length ? `可对照的情节顺序：${events.join(' → ')}。` : '请从原文整理关键情节。 ',
    thread ? `请探索这条可能的情绪线：${thread}。区分原文与推测，收到用户补充后修正理解。` : '请区分梦里明确写出的感受与推测；若信息不足，请询问用户并据补充修正。',
    '整体解读给出多种可能，说明每种读法所依据的情节。不要作吉凶预言或心理诊断。',
  ].join('\n')
}
