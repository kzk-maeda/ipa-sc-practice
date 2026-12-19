import type { Exchange } from '../contents/types'

export function SequenceDiagram({ exchange }: { exchange: Exchange }) {
  const { participants, messages } = exchange
  const actors = { L: participants[0], M: participants[1], R: participants.at(-1) }
  return <figure class="exchange">
    <figcaption>通信の流れ<span>各行を開くと詳細を表示</span></figcaption>
    <div class="exchange-lanes" aria-hidden="true">
      <span>{actors.L}</span>
      {participants.length === 3 && <span>{actors.M}</span>}
      <span>{actors.R}</span>
    </div>
    {messages.map(({ route, label, text }, index) => {
      const [from, to] = route.split('') as (keyof typeof actors)[]
      return <details open={index === 0}>
        <summary aria-label={`${index + 1}　${actors[from]}から${actors[to]}へ　${label}`}>
          <span class="exchange-number">{index + 1}</span>
          <span class="exchange-path" data-route={route}>
            <span>{label}</span>
            <i aria-hidden="true" />
          </span>
        </summary>
        <p>{text}</p>
      </details>
    })}
  </figure>
}
