import type { Frame } from '../contents/diagram'
import type { Lesson } from '../contents/types'
import { Scene, SceneDefs } from './attack-art'
import { Icon } from './content-icon'

const modes = { attack: '攻撃の流れ', defense: '対策した場合' } as const
type Mode = keyof typeof modes

function Controls() {
  return <div class="play-controls" data-controls="" hidden>
    <button type="button" data-back="" aria-label="前の場面"><Icon name="previous" /></button>
    <button type="button" data-play="" aria-label="再生">
      <span data-play-icon="play"><Icon name="play" /></span>
      <span data-play-icon="pause" hidden><Icon name="pause" /></span>
      <span data-play-icon="replay" hidden><Icon name="replay" /></span>
    </button>
    <button type="button" data-next="" aria-label="次の場面"><Icon name="next" /></button>
    <div class="stage-track" role="group" aria-label="場面を選ぶ">
      {[1, 2, 3, 4].map(n => <button type="button" data-jump="" aria-label={`場面${n}`}>
        <progress value="0" max="1" aria-hidden="true" />
      </button>)}
    </div>
    <select data-speed="" aria-label="再生速度">
      {[0.5, 1, 1.5, 2].map(n => <option value={String(n)} selected={n === 1}>{n}×</option>)}
    </select>
  </div>
}

function Caption({ mode, frame, index }: { mode: Mode; frame: Frame; index: number }) {
  return <figcaption>
    <div class="scene-heading">
      <span class="scene-number">{modes[mode]}　{index + 1} / 4</span>
      <h3>{frame.title}</h3>
    </div>
    <p>{frame.text}</p>
    {index === 3 && <button type="button" class="secondary" data-compare="">
      <Icon name="play" />{mode === 'attack' ? '対策' : '攻撃の流れ'}を最初から再生
    </button>}
  </figcaption>
}

export function AttackPlayer({ topic }: { topic: Extract<Lesson, { kind: 'attack-diagram' }> }) {
  return <section class="panel attack-player" aria-label="攻撃と対策の比較" data-player="">
    <div class="attack-intro">
      <div class="attack-title">
        <h1>{topic.name}{topic.fullName && <small>{topic.fullName}</small>}</h1>
        <div data-modes="" role="group" aria-label="表示の切り替え" hidden>
          {(['attack', 'defense'] as const).map(mode => <button type="button" data-mode={mode}
            aria-pressed={mode === 'attack' ? 'true' : 'false'}><Icon name={mode} />{modes[mode]}</button>)}
        </div>
      </div>
      <p>{topic.summary}</p>
    </div>
    <SceneDefs actors={topic.actors} />
    <div class="scene-frames">
      {(['attack', 'defense'] as const).map(mode =>
        topic[mode].map((frame, index) => <figure data-frame={mode}>
          <div class="scene-stage"><Scene actors={topic.actors} frame={frame} /></div>
          <Caption {...{ mode, frame, index }} />
        </figure>))}
    </div>
    <Controls />
    <div data-announcement="" class="attack-sr" role="status" />
  </section>
}
