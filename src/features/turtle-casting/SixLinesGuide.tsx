import { YaoDiagram } from './YaoDiagram'
import { useEffect, useState } from 'react'
import { coinMappings, defaultCoinMapping, hexagramCatalog, positions, trigramPatterns, lineTraits, type LineValue } from './casting'

const sections = [
  ['basics', '基础知识'],
  ['coins', '铜钱规则'],
  ['trigrams', '八卦'],
  ['hexagrams', '六十四卦'],
  ['changes', '本卦与变卦'],
  ['moving', '动爻'],
  ['classics', '卦辞与爻辞'],
  ['advanced', '进阶规则'],
] as const
const sectionId = (key: string) => `liuyao-${key}`

export function SixLinesGuide() {
  const [active, setActive] = useState<(typeof sections)[number][0]>('basics')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function updateChapter() {
      const chapter = [...sections].reverse().find(([key]) => {
        const element = document.getElementById(sectionId(key))
        return element && element.getBoundingClientRect().top <= 96
      })
      setActive(chapter?.[0] ?? 'basics')
    }
    function openLinkedChapter() {
      const chapter = sections.find(([key]) => window.location.hash === `#${sectionId(key)}`)
      if (!chapter) return
      setActive(chapter[0])
      document.getElementById(sectionId(chapter[0]))?.scrollIntoView?.({ behavior: 'instant' })
    }
    openLinkedChapter()
    window.addEventListener('hashchange', openLinkedChapter)
    window.addEventListener('scroll', updateChapter, { passive: true })
    return () => {
      window.removeEventListener('hashchange', openLinkedChapter)
      window.removeEventListener('scroll', updateChapter)
    }
  }, [])

  const content = {
    basics: <p>每一爻为阴或阳。六爻自下而上排列为{positions.join('、')}。起卦时间和所问事项随结果记录，卦象由六次结果决定。</p>,
    coins: <><p>每摇一次取三枚铜钱，三个分值相加得到一爻。两种计分方式可在摇卦页面切换。</p><p>六枚速起可一次摇六枚，也可手动录入六枚币面。按编号 1 至 6 对应初爻至上爻。字面固定为阴，背面固定为阳，此法不取动爻。</p><ul>{Object.entries(coinMappings).map(([key, mapping]) => <li key={key}>字面 {mapping.front}、背面 {mapping.back}{key === defaultCoinMapping && '（默认）'}</li>)}</ul></>,
    trigrams: <><p>每个经卦由三爻组成，阳爻为整线，阴爻为断线。图中最下方为第一爻。</p>
      <ul className="turtle-diagram-cards">{trigramPatterns.map(({ name, image, lines }) => (
        <li key={name}><YaoDiagram upper={lines} /><strong>{name}（{image}）</strong></li>
      ))}</ul>
    </>,
    hexagrams: <><p>下卦取初爻至三爻，上卦取四爻至上爻。以下按《周易》卦序排列。</p>
      <ol className="turtle-diagram-cards">{hexagramCatalog.map(({ number, fullName, upper, lower }) => (
        <li key={number}>
          <YaoDiagram upper={upper.lines} lower={lower.lines} />
          <div>
            <strong>{number}. {fullName}</strong>
            <span>上卦 {upper.name}（{upper.image}）</span>
            <span>下卦 {lower.name}（{lower.image}）</span>
          </div>
        </li>
      ))}</ol>
    </>,
    changes: <p>本卦取六爻原有阴阳。变卦将全部动爻的阴阳反转，保留静爻，再按上下卦查表。无动爻时只显示本卦。</p>,
    moving: <ul>{([6, 7, 8, 9] as const).map((value: LineValue) => {
      const { yang, moving } = lineTraits(value)
      const yinYang = yang ? '阳' : '阴'
      return <li key={value}>{value} · {moving ? '老' : '少'}{yinYang} · {moving ? `动，变${yang ? '阴' : '阳'}` : '静'}</li>
    })}</ul>,
    classics: <><p>卦辞对应整卦，爻辞对应具体爻位。站内解读收录六十四卦经文及本站白话，按实际动爻查看对应原文。</p><p>经文采用中國哲學書電子化計劃数字版。<a href="https://ctext.org/book-of-changes/zh" target="_blank" rel="noreferrer">《周易》原典</a></p></>,
    advanced: <p>纳甲、六亲、世应和用神待后续实现。Phase A 排盘范围为阴阳、动静、上下卦、本卦和变卦。</p>,
  }

  return <section className="content-panel rules-page turtle-guide" aria-labelledby="liuyao-title">
    <div className="page-heading"><h2 id="liuyao-title">六爻解说</h2></div>
    <div className="rules-layout">
      <aside className="rules-desktop-toc">
        <nav className={`rules-toc ${open ? 'is-open' : ''}`} aria-label="六爻解说目录">
          <button type="button" className="rules-toc-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>解说目录 · {sections.find(([key]) => key === active)?.[1]}</button>
          <div className="rules-toc-list">
            {sections.map(([key, title]) => <button type="button" key={key} className={active === key ? 'is-active' : ''} aria-current={active === key ? 'location' : undefined} onClick={() => {
              setActive(key)
              setOpen(false)
              const target = document.getElementById(sectionId(key))
              window.history.replaceState(window.history.state, '', "#")
              target?.focus({ preventScroll: true })
              target?.scrollIntoView?.({ behavior: 'instant' })
            }}>{title}</button>)}
          </div>
        </nav>
      </aside>
      <div className="rules-content">{sections.map(([key, title]) => <section key={key} id={sectionId(key)} tabIndex={-1} className="rules-section"><h2>{title}</h2>{content[key]}</section>)}</div>
    </div>
  </section>
}
