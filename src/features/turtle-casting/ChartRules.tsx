import { castHexagram, fullHexagramName, lineTraits, positions, type TurtleCastingRecord } from './casting'
import { buildNaJia, kinRelations, naJiaTable, palaceStages, shiPositions, useSpiritRules } from './naJia'

const source = 'https://www.shidianguji.com/zh/book/SDZJ0627/chapter/1lctz66s4vhui'
const example = castHexagram([9, 9, 6, 8, 8, 8])
const yinYang = (yang: boolean) => yang ? '阳爻（整线）' : '阴爻（断线）'
const steps = ['八纯卦原样', '翻初爻', '翻初爻、二爻', '翻初爻至三爻', '翻初爻至四爻', '翻初爻至五爻', '由五世卦翻回四爻', '由游魂卦翻回下卦三爻']
const comparisons = {
  兄弟: (palace: string, line: string) => `${line}与宫五行${palace}相同（同我）`,
  子孙: (palace: string, line: string) => `宫五行${palace}生爻五行${line}（我生）`,
  妻财: (palace: string, line: string) => `宫五行${palace}克爻五行${line}（我克）`,
  官鬼: (palace: string, line: string) => `爻五行${line}克宫五行${palace}（克我）`,
  父母: (palace: string, line: string) => `爻五行${line}生宫五行${palace}（生我）`,
}

function cellSource(hexagram: TurtleCastingRecord['chart']['original'], index: number) {
  const inner = index < 3
  return `${fullHexagramName(hexagram)}的${inner ? '下卦' : '上卦'}${inner ? hexagram.lower : hexagram.upper}，查纳甲表${inner ? '内卦' : '外卦'}第 ${index % 3 + 1} 格`
}

export function ChartRuleExample({ chart }: { chart: TurtleCastingRecord['chart'] }) {
  const layout = buildNaJia(chart)
  const movingChart = 'movingLines' in chart ? chart : undefined
  const movingIndex = layout.lines.findIndex((line) => line.moving)
  const index = Math.max(0, movingIndex)
  const line = chart.lines[index]
  const natal = layout.lines[index]
  const changed = movingChart?.changed
  const transformed = natal.transformed
  const palace = layout.palace
  return <section aria-label="拿这一卦举例">
    <h3>拿这一卦举例</h3>
    <p>{fullHexagramName(chart.original)}{changed && ` → ${fullHexagramName(changed)}`} · 拆看{line.position}</p>
    <dl className="turtle-rule-example">
      <dt>爻位</dt>
      <dd>{line.position}是从下往上数的第 {index + 1} 爻。第一次摇出的叫初爻，在最下面。表格按卦图从上往下画，摇卦记录则从最先摇出的初爻记起。</dd>
      <dt>爻值和动静</dt>
      <dd>{'value' in line
        ? `${line.value}对应${yinYang(line.yang)}，是${line.moving ? `动爻，翻转后画成${yinYang(line.changedYang)}。` : '静爻，阴阳不翻转。若其他爻发动，变卦列只画此静爻原有的阴阳线，不列化爻干支和六亲。本卦无动爻时不显示变卦列。'}`
        : `六枚速起按币面直接定阴阳，这一爻是${yinYang(line.yang)}。动静不适用，仅显示本卦。`}</dd>
      <dt>本卦干支和五行</dt>
      <dd>{cellSource(chart.original, index)}，取{natal.stemBranch}。{natal.stemBranch[0]}是天干，{natal.stemBranch[1]}是地支；{natal.element}是{natal.stemBranch[1]}的五行。</dd>
      <dt>本卦六亲</dt>
      <dd>{fullHexagramName(chart.original)}属{palace.name}宫，宫五行是{palace.element}。{comparisons[natal.kin](palace.element, natal.element)}，所以是{natal.kin}。</dd>
      {changed && transformed && <>
        <dt>化爻干支和六亲</dt>
        <dd>{cellSource(changed, index)}，取{transformed.stemBranch}。地支{transformed.stemBranch[1]}属{transformed.element}。〈动变章〉以本卦为六亲参照，让变化前后沿用同一个「我」；仍以{palace.name}宫{palace.element}比较，{comparisons[transformed.kin](palace.element, transformed.element)}，定为{transformed.kin}。</dd>
      </>}
    </dl>
  </section>
}

export function chartRuleContent(chart: TurtleCastingRecord['chart'] = example) {
  const { original } = chart
  const { palace, ying, lines } = buildNaJia(chart)
  const stageIndex = palaceStages.indexOf(palace.stage)
  const changed = 'changed' in chart ? chart.changed : undefined
  const motion = 'movingLines' in chart ? chart.movingLines : []
  const first = lines[0]
  const transformed = lines.find((line) => line.transformed)
  const six = 'movingLines' in chart ? chart.lines.find((line) => line.value === 6) : undefined
  return {
    moving: <><p>「爻位」是线在卦图中的位置，「爻值」和「动静」告诉你线怎么画、要不要翻面。摇卦从初爻到上爻，表格从上爻到初爻。</p>
      <ul>{([6, 7, 8, 9] as const).map((value) => {
        const { yang, moving } = lineTraits(value)
        return <li key={value}>{value} · {yinYang(yang)} · {moving ? `动，变${yinYang(!yang)}` : '静，保持原线'}</li>
      })}</ul><p>例如录入 6，在本卦画断线并标「动」，翻转后在变卦画整线。六枚速起只有币面对应的阴阳。</p>
      {six && changed && (() => {
        const index = positions.indexOf(six.position)
        const natal = lines[index]
        const next = natal.transformed
        if (!next) return null
        return <p>对照本卦的{six.position}：爻值 6，阴动变阳。{cellSource(original, index)}得{natal.stemBranch}{natal.element}、{natal.kin}；{cellSource(changed, index)}得{next.stemBranch}{next.element}。仍按本卦{palace.name}宫五行比较，{comparisons[next.kin](palace.element, next.element)}，得{next.kin}。</p>
      })()}</>,
    changes: <><p>「本卦」画摇出的原始六条线。「变卦」画所有动爻翻转后的六条线。初爻到三爻是内卦（下卦），四爻到上爻是外卦（上卦）。</p>
      <p>先把所有动爻同时翻转，静爻保留原线，再按新的上下卦认出变卦。</p>
      <p>{changed ? `例如${fullHexagramName(original)}的${motion.join('、')}一起翻转，得到${fullHexagramName(changed)}。` : `当前${fullHexagramName(original)}只显示本卦，没有变卦列。`}</p></>,
    najia: <><p>本卦或化爻下方的三个字依次是天干、地支和地支五行。先看该爻所在的经卦和内外位置，再依本组自下向上查第几格。</p>
      <div className="turtle-rule-table-scroll" role="region" aria-label="纳甲对照表" tabIndex={0}>
      <table className="turtle-rule-table turtle-rule-table-najia"><colgroup><col className="turtle-rule-trigram" /><col /><col /></colgroup>
        <thead><tr><th scope="col">经卦</th><th scope="col">内卦 · 初、二、三爻</th><th scope="col">外卦 · 四、五、上爻</th></tr></thead>
        <tbody>{Object.entries(naJiaTable).map(([name, row]) => <tr key={name}
          className={[original.lower, original.upper, changed?.lower, changed?.upper].some((trigram) => trigram === name) ? 'turtle-rule-table-used' : undefined}>
          <th scope="row">{name}</th><td>{row.inner.join('、')}</td><td>{row.outer.join('、')}</td>
        </tr>)}</tbody></table>
      </div>
      <p>高亮为此例本卦及适用变卦用到的经卦。子亥属水，寅卯属木，巳午属火，申酉属金，辰戌丑未属土。</p>
      <p>例如{cellSource(original, 0)}，得到{first.stemBranch}{first.element}。</p>
      <p><a href={source}>《增删卜易》卷一〈八宫章〉、〈浑天甲子章〉</a>及<a href="https://zh.wikisource.org/zh-hans/增删卜易#納甲歌">卷前〈纳甲歌〉</a>。</p></>,
    palace: <><p>「{palace.name}宫 · {palace.element} · {palace.stage}」依次告诉你本卦是哪一宫的成员、该宫属什么五行、它排在本宫哪一世。「世」「应」是表格上相隔三爻的两个位置，可用来对照己方与对方。</p>
      <p>按八宫卦序找本卦。从每宫的八纯卦起，依次翻初爻到五爻得一世到五世，随后翻回四爻得游魂，再翻回下卦三爻得归魂。找到世次后按下列位置标「世」「应」。</p>
      <ul>{palaceStages.map((stage, i) => <li key={stage}>{stage}：世在{positions[shiPositions[i] - 1]}，应在{positions[(shiPositions[i] + 2) % 6]}</li>)}</ul>
      <p>例如从{palace.name}宫的八纯卦出发，{steps[stageIndex]}得到{fullHexagramName(original)}，对应{palace.stage}。在表中找{positions[palace.shi - 1]}的「世」和{positions[ying - 1]}的「应」。</p>
      <p><a href={source}>《增删卜易》卷一〈八宫章〉、〈世应章〉</a></p></>,
    kin: <><p>「六亲」表示本卦宫五行与这条爻的地支五行之间的关系。以本卦宫五行为「我」，看是谁生谁、谁克谁。木、火、土、金、水依次相生，隔一位相克。</p>
      <div className="turtle-rule-table-scroll" role="region" aria-label="六亲对照表" tabIndex={0}>
      <table className="turtle-rule-table turtle-rule-table-kin"><colgroup><col /><col /></colgroup>
        <thead><tr><th scope="col">比较方向</th><th scope="col">六亲</th></tr></thead><tbody>
        {kinRelations.map(([kin, relation]) => <tr key={kin}><td>{relation}</td><td>{kin}</td></tr>)}
      </tbody></table>
      </div>
      <p>例如初爻{first.stemBranch}{first.element}：{comparisons[first.kin](palace.element, first.element)}，得{first.kin}。</p>
      {transformed?.transformed ? <p>{transformed.position}化{transformed.transformed.stemBranch}{transformed.transformed.element}：仍以本卦{palace.name}宫{palace.element}为「我」，{comparisons[transformed.transformed.kin](palace.element, transformed.transformed.element)}，得{transformed.transformed.kin}。</p>
        : <p>化爻示例：地泽临变地山谦时，三爻化丙申金，仍以本卦坤宫土为「我」，土生金，得子孙。</p>}
      <p><a href={source}>《增删卜易》卷一〈六亲歌章〉、〈动变章〉</a></p></>,
    yongshen: <><p>「用神分析」让你为原问题选择主要观察的六亲和爻。先弄清问谁、问什么，再按下列对象取类。</p>
      <ul>{useSpiritRules.map(({ kin, examples }) => <li key={kin}>{examples}，可取{kin}。</li>)}</ul>
      <p>程序建议只按原问题里明确的对象提示类别、列出本卦候选。未确认时显示「用户尚未确认用神」。用户选择类别即确认类别；有多个候选时可自行选一爻，或只保留类别。切换类别会清除旧爻；本卦缺该六亲时会提示并查找伏神候选。</p>
      <p>例如问回款，按所问财款可取妻财。若本卦有两条妻财，候选卡可对照干支、世应和适用的动静；点选后才把那条爻记为用户选择。</p>
      <p><a href={source}>《增删卜易》卷一〈用神章〉</a></p></>,
  }
}

export function AdvancedChartRules() {
  return <>
    <section>
      <h3>找不到对应的爻（伏神）</h3>
      <p>先按所问对象选了六亲，却在本卦六行里一条也找不到时，会遇到这个问题。</p>
      <p>例如地雷复问父母，逐行查看会发现本卦没有父母爻。<strong>规则说明</strong> · 传统上会查本宫首卦：地雷复属坤宫，坤为地的二爻「乙巳火」是父母，可用来对照缺项时的查法。</p>
      <p>当前页面会提示「本卦无父母爻」，并列出本宫首卦同类的伏神。把伏神投回本卦同一爻位，该位置的本卦爻就是飞神。每条候选都会显示干支、五行、六亲和飞伏生克方向。另例：天山遁取子孙，初爻伏甲子水，飞神为丙辰土，飞神土克伏神水。 <a href="https://www.shidianguji.com/book/XYXZSBY/chapter/1lzxsny7d9s7d">《增删卜易》卷二〈飞伏神章〉</a></p>
    </section>
    <section>
      <h3>找到多条对应的爻（候选取舍）</h3>
      <p>按问题选定六亲后，有时本卦里会出现两条或更多同类爻。</p>
      <p>例如风天小畜问回款，取妻财。逐行看六亲，三爻甲辰土和四爻辛未土都是妻财，四爻又标「应」，两条都列为候选。</p>
      <p>当前页面会列出各候选的爻位、干支、世应和适用的动静。程序没有唯一选择依据时，由用户确认具体一爻，也可以只保留类别。</p>
    </section>
    <section>
      <h3>选定后怎么看这条爻（旺衰）</h3>
      <p>选定用神后，若要按传统方法判断这条爻在起卦时强弱如何，就会遇到旺衰问题。</p>
      <p>例如子月辰日看甲子水，月建子水与爻同类，日辰辰土克爻水，页面会并列两条依据。相冲另列，例如午与子冲；可与五行生克同时出现。</p>
      <p>历法沿用项目的 lunar-typescript。项目原先只取农历日期和时辰，没有单独的月建干支口径。本功能用库的精确节气月，以北京时间节气时刻交月。日辰沿用当地公历日期口径，用记录时区在午夜换日；23 点进入子时，日辰仍属当天。时间或时区不可靠时，提示无法计算。</p>
      <p>本卦和伏神候选均显示月建、日辰的同类及双向生克，另标六冲。两项作用分别呈现，暂不计算综合旺衰、吉凶或应期。 <a href="https://github.com/6tail/lunar-typescript">历法库来源</a></p>
    </section>
  </>
}

export function ChartExplanation({ chart, layout }: {
  chart: TurtleCastingRecord['chart']
  layout: ReturnType<typeof buildNaJia>
}) {
  const changed = 'changed' in chart ? chart.changed : undefined
  const { palace } = layout
  const moving = 'movingLines' in chart ? chart.movingLines.join('、') || '无动爻' : '此法不取动爻'
  return <details className="turtle-chart-rules">
    <summary>本卦排盘说明</summary>
    <p>本次排盘 · {fullHexagramName(chart.original)}{changed && ` → ${fullHexagramName(changed)}`}</p>
    <p>{palace.name}宫属{palace.element} · {palace.stage} · {positions[palace.shi - 1]}为世、{positions[layout.ying - 1]}为应。动爻状态：{moving}。</p>
    <ul>{[...chart.lines].reverse().map((line, index) => {
      const natal = layout.lines[chart.lines.length - 1 - index]
      const next = natal.transformed
      return <li key={line.position}>
        <strong>{line.position}</strong> · {'value' in line && `爻值 ${line.value} · `}{yinYang(line.yang)}
        {'moving' in line && (line.moving ? ` → ${yinYang(line.changedYang)}` : ' · 静')}
        {natal.role && ` · ${natal.role}`}。
        <p>本爻 {natal.stemBranch}{natal.element}、{natal.kin}。{comparisons[natal.kin](palace.element, natal.element)}。</p>
        {next && <p>化爻 {next.stemBranch}{next.element}、{next.kin}。仍以{palace.name}宫{palace.element}为参照，{comparisons[next.kin](palace.element, next.element)}。</p>}
      </li>
    })}</ul>
  </details>
}

export function GuideChartExample() {
  return <ChartRuleExample chart={example} />
}
