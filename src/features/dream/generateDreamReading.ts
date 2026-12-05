import type { DreamDraft } from './dreamReading'

const collaboration = /和.{0,12}(?:好友|朋友|同学|同伴)|跟.{0,12}(?:好友|朋友|同学|同伴)|与.{0,12}(?:好友|朋友|同学|同伴)|好友|并肩|联手/
const retreat = /逃脱|逃出|逃跑|逃离|逃避|躲避|躲藏|避险|躲起来|逃了|逃走|躲/
const rescue = /救了|救下|救出|解救|拯救|救助|救人|救回|救了/
const danger = /感染|危险|追赶|追杀|灾害|冲突|对抗/
const disruption = /错过|取消|迟到|中断|找不到|迷路/
const resolution = /回家|到达|赶上|找到|抵达|终于/
const pivot = /后来|最后|突然|但是|却|转而|结果|终于/
const quote = (text: string) => `「${text.length > 72 ? text.slice(0, 72) + '…' : text}」`

export function generateDreamReading({ dream, feeling }: DreamDraft) {
  const events = (dream.match(/[^，。！？；、,.!?;\n]+/gu) ?? [])
    .map((part) => part.trim())
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
  if (!events.length) throw new Error('梦境中缺少可辨认的情节。')
  const waking = feeling.trim()
  const narrative = events.filter((part) => !/^醒(?:来|后)/.test(part))
  const story = narrative.length ? narrative : events
  const first = story[0]
  const last = story[story.length - 1]
  const retreatIndex = story.findIndex((part) => retreat.test(part))
  const rescueIndex = story.findIndex((part, index) => index >= retreatIndex && rescue.test(part))
  const ally = story.find((part) => collaboration.test(part))
  const threat = story.find((part) => danger.test(part))
  const turn = story.find((part, index) => index > 0 && pivot.test(part)) ?? story[1]
  const directFeeling = waking ? `醒后感受是你写下的${quote(waking)}。` : '醒后的感受未提供；梦中的情绪变化只能作为可能的读法。'

  if (retreatIndex >= 0 && rescueIndex >= 0) {
    const before = story[retreatIndex]
    const after = story[rescueIndex]
    const company = ally ? `同伴线索是${quote(ally)}。` : ''
    return {
      episodes: `梦以${quote(threat ?? first)}建立处境，随后出现${quote(before)}，并走到${quote(after)}。${company}`,
      turning: `从${quote(before)}到${quote(after)}，目标从避险转向救人。其间可能有压力、确定感或主动性的变化；也可能只是情节升级。${directFeeling}`,
      overall: ally
        ? `把${quote(ally)}与${quote(after)}放在一起，可以把这场梦读成${ally.includes('好友') ? '好友' : '同伴'}并肩、从避险到救人：理解这段经历时，可以分别留意相互支持，以及行动目标从保全自己扩大到帮助他人。另一种读法是梦以救援结局收束了开头的危机，未必对应现实中的责任。`
        : `${quote(before)}与${quote(after)}构成从避险到救人的变化。可读作行动目标扩大，也可读作危机叙事以救援结尾；两种读法都取决于你如何看待梦里的行动。`,
    }
  }

  const setback = story.find((part) => disruption.test(part))
  const outcome = [...story].reverse().find((part) => resolution.test(part))
  if (setback && outcome && story.indexOf(setback) < story.lastIndexOf(outcome)) {
    return {
      episodes: `梦先写${quote(setback)}，后来出现${quote(outcome)}。`,
      turning: `转折在于${quote(setback)}之后仍走到${quote(outcome)}。这可能涉及受阻后改用别的办法，情绪也可能没有明显变化。${directFeeling}`,
      overall: `把${quote(setback)}和${quote(outcome)}对照，可以从遭遇中断后调整安排来理解；也可能只是梦把一次绕路写成了完整经历。哪种读法更贴近，要看你更在意受阻还是最后到达。`,
    }
  }

  if (!turn) {
    return {
      episodes: `记下来的主要画面是${quote(first)}。`,
      turning: `${quote(first)}是目前可辨认的片段，原文还不足以确认前后的转折。${directFeeling}`,
      overall: `可以先把${quote(first)}看成一个独立画面。它也可能与你近期的记忆有联系；如果补充在这个画面之前或之后发生的事，才能进一步区分这两种理解。`,
    }
  }

  return {
    episodes: `梦从${quote(first)}开始，接着出现${quote(turn)}${turn === last ? '。' : `，最后写到${quote(last)}。`}`,
    turning: `从${quote(first)}到${quote(turn)}，叙述的注意点发生了变化。这个过渡可能是梦中感受改变的一刻，也可能只是场景切换。${directFeeling}`,
    overall: `把${quote(first)}和${quote(last)}放在一起，可以沿着开头到结尾的变化理解；如果它们之间并无因果，也可以看作梦把两幅画面并置。你可以补充最有分量的是哪一幕，以及它是否让你想起具体经历。`,
  }
}
