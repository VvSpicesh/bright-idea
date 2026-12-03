export function YaoLine({ yang }: { yang: boolean }) {
  return <span className={`turtle-yao ${yang ? 'is-yang' : 'is-yin'}`} role="img" aria-label={yang ? '阳' : '阴'}>
    <span /><span />
  </span>
}

export function YaoDiagram({ upper, lower }: { upper: readonly boolean[]; lower?: readonly boolean[] }) {
  return <div className="turtle-diagram">
    {(lower ? [upper, lower] : [upper]).map((lines, group) => (
      <div className="turtle-trigram-lines" key={group}>
        {[...lines].reverse().map((yang, index) => <YaoLine key={index} yang={yang} />)}
      </div>
    ))}
  </div>
}
