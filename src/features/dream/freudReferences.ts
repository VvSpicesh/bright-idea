import type { DreamDraft } from './dreamReading'
import { normalizeImageQuery } from './traditionalImageSearch'

const original = 'https://www.gutenberg.org/files/66048/66048-h/66048-h.htm'

export const freudReferences = [
  { id: 'exam', kind: '书中案例', title: '考试梦：重回历史考试', chapter: '第五章（d）典型梦', anchor: 'Page_232',
    keywords: ['考试', '考场', '考卷', '试卷', '重考'],
    summary: '作者举自己的梦为例：他反复梦见在大学考历史，而那门考试在现实中已经通过。这个例子可以和当时面临的考核、过去考试的经历并读。' },
  { id: 'naked', kind: '书中主题', title: '典型梦：衣着不足时的窘迫', chapter: '第五章（d）典型梦', anchor: 'Page_203',
    keywords: ['裸体', '裸露', '露背', '没穿衣服', '衣着不足', '当众换衣服'],
    summary: '原文比较衣着不足、感到窘迫以及旁人似乎并不在意的梦境。阅读时可以区分梦者自己的感受和旁人在梦中实际做了什么。' },
  { id: 'flying', kind: '书中主题', title: '典型梦：飞行与坠落', chapter: '第五章（d）典型梦', anchor: 'Page_235',
    keywords: ['飞起来', '飞行', '飞翔', '坠落', '腾空'],
    summary: '作者将飞行、悬浮和坠落列为反复出现的梦境形式，讨论动作感觉与个人回忆的关系，并指出同一种梦境形式并没有统一的含义。' },
  { id: 'teeth', kind: '书中主题', title: '典型梦：牙齿脱落', chapter: '第五章（d）典型梦', anchor: 'Page_235',
    keywords: ['掉牙', '掉了牙', '牙掉了', '牙齿脱落'],
    summary: '书中讨论了牙齿脱落的梦，并联系个案联想及当时的语言用法提出解释。这些属于作者在特定语境下的讨论，不能仅凭掉牙这个画面套用到读者身上。' },
  { id: 'recent', kind: '书中概念', title: '近期印象与不起眼的细节', chapter: '第五章（a）梦中的近期印象与无关紧要的印象', anchor: 'Page_139',
    keywords: ['梦的材料', '梦的来源', '近期印象', '白天经历', '日间残余', '日间残留'],
    summary: '原文讨论近期经历如何给梦提供材料，包括白天不太显眼的片段。阅读时可区分梦里出现了什么，以及梦者能否想起它与近期经历的具体联系。' },
  { id: 'condensation', kind: '书中概念', title: '梦的工作：凝缩', chapter: '第六章（a）凝缩工作', anchor: 'Page_261',
    keywords: ['凝缩', '梦的工作', '合成人物', '人物合并'],
    summary: '作者用凝缩描述梦中一个人物或画面可能同时汇集多条联想。原文比较简短的梦境记述与更丰富的联想材料，二者并不逐项对应。' },
  { id: 'displacement', kind: '书中概念', title: '梦的工作：移置', chapter: '第六章（b）移置工作', anchor: 'Page_283',
    keywords: ['移置', '置换', '梦的工作', '情绪重心'],
    summary: '作者用移置描述梦中的显著细节与梦者事后联想中更在意的事情可能不同。这个概念可帮助比较两者的重点，无法单凭一个细节推出固定含义。' },
] as const

export function searchFreudReferences(query: string) {
  const normalized = normalizeImageQuery(query)
  const terms = normalized.split(/\s+/)
  if (!normalized) return []
  return freudReferences.filter(({ keywords }) => terms.every((term) =>
    keywords.some((keyword) => keyword === term || (term.length >= 2 && term.includes(keyword)))))
}

export function freudSourceUrl(anchor: string) {
  return `${original}#${anchor}`
}

export function dreamAssociationQuestions({ dream, feeling }: DreamDraft) {
  const scenes = dream.split(/[。！？；\n]+/).map((part) => part.trim()).filter(Boolean)
  if (!scenes.length) return []
  const first = scenes.find((part) => !/^醒(?:来|后)/.test(part)) ?? scenes[0]
  const last = scenes.filter((part) => !/^醒(?:来|后)/.test(part)).at(-1)
  const quote = (part: string) => `「${part.length > 72 ? part.slice(0, 72) + '…' : part}」`
  const questions = [`梦里的${quote(first)}让你想起近期哪件事、哪段记忆，或者暂时没有联想？`]
  if (feeling.trim()) {
    questions.push(`你选了${quote(feeling.trim())}。它更贴近${quote(last ?? first)}这一幕，还是梦中的其他时刻？`)
  } else if (last && last !== first) {
    questions.push(`对照开头和${quote(last)}，哪一幕让你更在意？如果分不出，也可以先保留这个疑问。`)
  }
  return questions
}
