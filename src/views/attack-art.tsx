import type { AttackDiagram, Frame, Place, Route, Signal, SymbolId } from '../contents/diagram'

// Drawings are centered on (0,0). Each actor inherits the colour of its role
// in the current frame. A second ink colour keeps details legible at phone size.
function Monitor() {
  return <>
    <rect x="-56" y="-44" width="112" height="75" rx="8" class="art-surface" />
    <path d="M-55 17H55M-12 32l-3 12m27-12 3 12m-38 0h46" />
    <circle cy="24" r="1.5" fill="currentColor" />
  </>
}

function Portrait() {
  return <>
    <circle cy="-9" r="10" class="art-inlay" />
    <path d="M-19 15a19 16 0 0 1 38 0z" class="art-inlay" />
  </>
}

function ActorArt({ symbol }: { symbol: SymbolId }) {
  switch (symbol) {
    case 'mail':
      return <>
        <path class="art-surface" d="M-54-12 0-48l54 36v45q0 6-6 6h-96q-6 0-6-6z" />
        <rect class="art-inlay" x="-39" y="-43" width="78" height="63" rx="6" />
        <path d="M-22-27h44m-44 12H7" class="art-ink" />
        <path d="m-54-12 54 30 54-30v45q0 6-6 6h-96q-6 0-6-6z" class="art-surface" />
        <path d="m-51 36 35-26m32 0 35 26" />
        <g transform="translate(42 -33)"><circle r="16" class="art-danger" /><path d="M0-7V1m0 6v.2" class="art-ink" /></g>
      </>
    case 'user':
      return <>
        <Monitor />
        <g transform="translate(-17 -11)"><Portrait /></g>
        <path d="M12-20h26M12-8h18" class="art-ink" />
        <rect class="art-inlay" x="32" y="-6" width="32" height="53" rx="6" />
        <path d="M44 0h8m-7 40h6" class="art-ink" />
      </>
    case 'fake':
    case 'browser':
      return <>
        <rect x="-55" y="-43" width="110" height="86" rx="8" class="art-surface" />
        <path d="M-54-24H54m-96-10h.2m9 0h.2m9 0h.2" />
        <path d="M-38-9h76v13h-76zm0 24H0m-38 12h23" class="art-ink" />
        {symbol === 'fake' ? <g transform="translate(40 22)">
          <path d="M0-23 26 22h-52z" class="art-danger" />
          <path d="M0-5V6m0 8v.2" class="art-ink" />
        </g> : <path d="M19 12h19v16H19z" class="art-inlay" />}
      </>
    case 'credentials':
    case 'account':
      return <>
        {symbol === 'credentials' && <path d="M-44-35v-9h102v68h-9" />}
        <rect x="-53" y="-34" width="102" height="71" rx="8" class="art-surface" />
        <g transform="translate(-26 1) scale(.84)"><Portrait /></g>
        <path d="M1-12h32M1 0h23M2 14h.2m10 0h.2m10 0h.2m10 0h.2" class="art-ink" />
        {symbol === 'credentials' && <path d="M-43 44h86" />}
      </>
    case 'server':
      return <>{[-34, -3, 28].map(y => <g transform={`translate(0 ${y})`}>
        <rect x="-48" y="-13" width="96" height="26" rx="6" class="art-surface" />
        <path d="M-35-4v8m8-8v8m8-8v8" />
        <circle cx="32" r="3" class="art-led" />
        <path d="M5 0h9" class="art-ink" />
      </g>)}</>
    case 'database':
      return <>
        <path d="M-44-31v61a44 14 0 0 0 88 0v-61" class="art-surface" />
        <ellipse rx="44" ry="14" cy="-31" class="art-inlay" />
        <path d="M-44-11a44 14 0 0 0 88 0m-88 20a44 14 0 0 0 88 0" />
        <path d="M26-14h.1m0 20h.1m0 20h.1" class="art-ink" />
      </>
    case 'post':
      return <>
        <path d="M-49-33q0-8 8-8h82q8 0 8 8v52q0 8-8 8H-7l-24 18V27h-10q-8 0-8-8z" class="art-surface" />
        <path d="M-32-23h62m-62 15h41m-41 15h52" class="art-ink" />
      </>
    case 'intermediary':
      return <>
        <path d="M-47 42q2-23 17-27c-21-26 6-61 30-61s51 35 30 61q15 4 17 27z" class="art-surface" />
        <path d="M-28-13Q0-36 28-13l-7 23h-42z" class="art-inlay" />
        <path d="m-15-7 7 3m16 0 7-3M-34 22h68l-4 20h-60z" />
      </>
    case 'dns':
      return <>
        <circle r="40" cx="-13" cy="-5" class="art-surface" />
        <ellipse rx="19" ry="40" cx="-13" cy="-5" />
        <path d="M-52-5h78m-72-21h66m-66 42h14" />
        <rect x="-16" y="5" width="73" height="39" rx="6" class="art-inlay" />
        <path d="M-3 18h9m10 0h28M-3 31h9m10 0h18" class="art-ink" />
      </>
    case 'crowd':
      return <>{['0 -26', '-34 20', '34 20'].map(xy =>
        <g transform={`translate(${xy}) scale(.5)`} stroke-width="5"><Monitor /><path d="M0-27v15m0 10v1" class="art-ink" /></g>)}</>
    case 'files':
      return <>
        <path d="M-52 38v-69h39l11 12h50v57z" class="art-surface" />
        <path d="M-24 15v-55h46l16 16v39zM22-40v16h16" class="art-inlay" />
        <path d="M-9-15h27M-9-4H9" class="art-ink" />
        <path d="M-52 38l10-34H58L48 38z" class="art-surface" />
      </>
    case 'backup':
      return <>
        <rect x="-51" y="-36" width="102" height="74" rx="10" class="art-surface" />
        <path d="M-50 15H50M-36 26h20" />
        <path d="M-19-10a19 19 0 1 1 6 14M-28-19l9 10 10-11M0-21v12l9 4" class="art-ink" />
        <circle cx="34" cy="26" r="3" class="art-led" />
      </>
    case 'package':
      return <>
        <path d="M-46-25 0-46l46 21v48L0 46l-46-23z" class="art-surface" />
        <path d="m-46-25 46 21 46-21M0-4v50M-22-35l46 21V3" />
        <path d="m-32 5 15 7" class="art-ink" />
      </>
    case 'factory':
      return <>
        <path d="M-53 40v-83h22l4 38 34-19v19l43-19v64z" class="art-surface" />
        <path d="M-40 9h14v15h-14zM-8 9H6v15H-8zM24 9h14v15H24z" class="art-inlay" />
        <path d="M-51-30h20" />
      </>
  }
}

const glyphs: Record<Signal, string> = {
  mail: 'M-11-7h22V8h-22z M-11-7 0 1l11-8',
  link: 'M-10 0h19M2-7l7 7-7 7',
  data: 'M-8-10h11l5 5v15H-8z M-3-2h6m-6 6h6',
  warning: 'M0-8V2m0 6v.2',
  key: 'M-3 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0H11v5M5 0v4',
  lock: 'M-8-1H8v11H-8zM-5-1v-5a5 5 0 0 1 10 0v5 M0 4v1',
  shield: 'M0-11l9 4V0q-1 7-9 11Q-8 7-9 0v-7z M-4-1l3 4 5-6',
  stop: 'M-7-7 7 7M-7 7 7-7',
  flood: 'M-8-8h16m-16 8h16M-8 8h16',
}

const x = { L: 100, M: 340, R: 580 }
const positions = Object.keys(x) as Place[]
const glyphId = (place: Place) => 'actor-' + place

export function SceneDefs({ actors }: { actors: AttackDiagram['actors'] }) {
  return <svg width="0" height="0" class="scene-defs" aria-hidden="true">
    <defs>
      {positions.map((pos, i) => <g id={glyphId(pos)} fill="none" stroke="currentColor" stroke-width="3.6"
        stroke-linecap="round" stroke-linejoin="round"><ActorArt symbol={actors[i][0]} /></g>)}
    </defs>
  </svg>
}

// Show the consequence at the destination, separately from the moving signal.
function Change({ change }: { change: NonNullable<Frame['change']> }) {
  if (change === 'form') return <g fill="currentColor">
    {[-28, -16, -4, 8, 20].map(cx => <circle cx={cx} cy="-2" r="4" />)}
  </g>
  if (change === 'busy') return <g>
    <rect x="-39" y="-13" width="78" height="26" rx="6" fill="#102745" />
    {[-30, -18, -6, 6, 18, 30].map(x => <rect x={x - 4} y="-8" width="8" height="16" rx="2" fill="currentColor" />)}
  </g>
  if (change === 'tampered') return <g>
    <path d="M-45-18h90v32h-90z" fill="#a53333" />
    <path d="M-34-8h42m-42 12h26m24-6h20m-10-9V7" class="art-ink" stroke-width="4" />
  </g>
  const mark = { exposed: 'key', locked: 'lock', verified: 'shield', rejected: 'stop' } as const
  return <g transform="translate(41 22) scale(1.3)">
    <circle r="19" class="packet-core" />
    <path d={glyphs[mark[change]]} class="packet-mark" />
  </g>
}

// Short paths pass between neighbouring actors. Long ones arc over the
// middle actor. A local event has no path and pulses over the affected actor.
function track(route: Route) {
  const from = x[route[0] as Place]
  const to = x[route.at(-1) as Place]
  const dir = Math.sign(to - from)
  const center = (from + to) / 2
  if (from === to) return { center, d: '', y: 95, end: center, dir }
  if (Math.abs(from - to) > 240) {
    const end = to - dir * 48
    return { center, d: `M${from + dir * 48} 107 Q340 -5 ${end} 107`, y: 51, end, dir }
  }
  const end = to - dir * 71
  return { center, d: `M${from + dir * 71} 149 Q${center} 80 ${end} 149`, y: 115, end, dir }
}

export function Scene({ actors, frame }: { actors: AttackDiagram['actors']; frame: Frame }) {
  const { signal, tag, route } = frame
  const { center, d, end, y, dir } = track(route)
  const target = route.at(-1)
  const blocked = signal === 'stop'
  const distant = Math.abs(end - center) > 100
  const tagX = Math.max(104, Math.min(576, center))
  const tagY = distant ? 20 : d ? 53 : 37
  return <svg class="attack-scene" viewBox="0 0 680 276" aria-hidden="true" data-signal={signal}>
    <path d="M105 155H575" class="scene-network" />
    {positions.map((pos, i) => <g transform={`translate(${x[pos]} 158)`}
      class={pos === target && !blocked ? 'receiving' : pos === route[0] ? 'sending' : ''}>
      <ellipse rx="70" ry="12" cy="57" class="actor-platform" />
      <ellipse rx="51" ry="7" cy="57" class="actor-shadow" />
      <use href={`#${glyphId(pos)}`} />
      {pos === target && frame.change && <g data-change=""><Change change={frame.change} /></g>}
      <text y="96">{actors[i][1]}</text>
    </g>)}
    {d && <path d={d} class="scene-path" data-path="" pathLength="100" />}
    {signal === 'flood' && <g class="scene-waves">
      <path d="M163 88Q221 56 276 88M168 186Q224 210 270 186" />
    </g>}
    {d && !blocked && <path class="scene-arrow" d="m-9-9 9 9-9 9"
      transform={`translate(${end} ${distant ? 107 : 149}) rotate(${(dir < 0 ? 180 : 0) + dir * (distant ? 30 : 54)})`} />}
    <g class="scene-tag" transform={`translate(${tagX} ${tagY})`}>
      <rect x="-89" y="-18" width="178" height="36" rx="18" />
      <text y="7">{tag}</text>
    </g>
    <g data-packet="" transform={`translate(${center} ${y})`}>
      <circle r="27" class="packet-halo" opacity=".23" />
      <circle r="19" class="packet-core" />
      <path d={glyphs[signal]} class="packet-mark" transform={signal === 'link' && dir < 0 ? 'rotate(180)' : undefined} />
    </g>
  </svg>
}
