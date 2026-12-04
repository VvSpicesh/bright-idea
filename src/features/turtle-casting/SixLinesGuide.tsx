import { YaoDiagram } from './YaoDiagram'
import { useEffect, useState } from 'react'
import { coinMappings, defaultCoinMapping, hexagramCatalog, positions, trigramPatterns } from './casting'
import { AdvancedChartRules, chartRuleContent, GuideChartExample } from './ChartRules'

const source = 'https://www.shidianguji.com/zh/book/SDZJ0627/chapter/1lctz66s4vhui'

const sections = [
  ['basics', '基础知识'],
  ['coins', '铜钱规则'],
  ['trigrams', '八卦'],
  ['hexagrams', '六十四卦'],
  ['classics', '卦辞与爻辞'],
  ['chart-rules', '排盘规则'],
  ['changes', '本卦与变卦'],
  ['moving', '动爻'],
  ['najia', '纳甲'],
  ['palace', '八宫与世应'],
  ['kin', '六亲'],
  ['yongshen', '用神取法'],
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

  const rules = chartRuleContent()
  const content = {
    'chart-rules': <GuideChartExample />,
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
    changes: rules.changes,
    moving: rules.moving,
    classics: <><p>卦辞对应整卦，爻辞对应具体爻位。站内解读收录六十四卦经文及本站白话，按实际动爻查看对应原文。</p><p>经文采用中國哲學書電子化計劃数字版。<a href="https://ctext.org/book-of-changes/zh" target="_blank" rel="noreferrer">《周易》原典</a></p></>,
    najia: rules.najia,
    palace: rules.palace,
    kin: rules.kin,
    yongshen: <>{rules.yongshen}
      <h3>三枚逐爻示例</h3>
      <p>问合同进度，依次录入 7、7、7、9、7、7，得乾为天，乾宫金。初到上依次为甲子水子孙、甲寅木妻财、甲辰土父母（应）、壬午火官鬼（动）、壬申金兄弟、壬戌土父母（世）。四爻动变风天小畜，化辛未土父母。合同可取父母，三爻和上爻均为本卦候选，可按所问对象确认其中一爻或只确认类别。</p>
      <h3>六枚速起示例</h3>
      <p>背、字、字、字、字、字得地雷复，坤宫土，一世。初到上依次为庚子水妻财（世）、庚寅木官鬼、庚辰土兄弟、癸丑土兄弟（应）、癸亥水妻财、癸酉金子孙。问回款可取妻财，候选为初爻和五爻。此法不取动爻。</p>
      <h3>六枚速起风天小畜：从卦义到用神</h3>
      <p>由初至上为背、背、背、字、背、背。普通卦义聚焦先做小规模积累，并核对支持是否足以继续。问回款时，所问对象是应收财款，取妻财；三爻甲辰土和四爻辛未土同属妻财。三爻在下卦末位，无世应，可核对己方交付及请款材料。四爻在上卦起点，为应，可核对对方的验收、付款权限和安排。世应帮助区分双方，六枚法动静不适用。这些线索用来核对现实条件，旺衰、吉凶及应期另需依据。</p>
      <p><a href={source}>《增删卜易》卷一〈用神章〉及〈用神元神忌神仇神章〉乾变小畜例</a></p></>,
    advanced: <AdvancedChartRules />,
  }

  const rulesStart = sections.findIndex(([key]) => key === 'chart-rules')
  const rulesEnd = sections.findIndex(([key]) => key === 'yongshen')
  const renderSection = ([key, title]: (typeof sections)[number]) =>
    <section key={key} id={sectionId(key)} tabIndex={-1} className="rules-section"><h2>{title}</h2>{content[key]}</section>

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
      <div className="rules-content">
        {sections.slice(0, rulesStart).map(renderSection)}
        <section id={sectionId('chart-rules')} tabIndex={-1} className="rules-section">
          <h2>排盘规则</h2>
          {content['chart-rules']}
          {sections.slice(rulesStart + 1, rulesEnd).map(renderSection)}
        </section>
        {sections.slice(rulesEnd).map(renderSection)}
      </div>
    </div>
  </section>
}
