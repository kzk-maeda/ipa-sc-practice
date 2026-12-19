// Each scene has a left, middle and right actor. A single position means
// something changes at that actor, a pair means information travels between them.
export type Place = 'L' | 'M' | 'R'
export type Route = Place | 'LM' | 'ML' | 'MR' | 'RM' | 'LR' | 'RL'
export type SymbolId = 'mail' | 'user' | 'fake' | 'account' | 'credentials' | 'browser' | 'database'
  | 'server' | 'post' | 'intermediary' | 'dns' | 'crowd' | 'files' | 'backup' | 'package' | 'factory'
export type Signal = 'mail' | 'link' | 'key' | 'data' | 'warning' | 'lock' | 'shield' | 'stop' | 'flood'
type Actor = [symbol: SymbolId, label: string]
type Change = 'form' | 'tampered' | 'exposed' | 'busy' | 'locked' | 'verified' | 'rejected'
export type Frame = { route: Route; signal: Signal; tag: string; title: string; text: string; change?: Change }
type Sequence = [Frame, Frame, Frame, Frame]
export type AttackDiagram = {
  kind: 'attack-diagram'
  actors: [Actor, Actor, Actor]
  attack: Sequence
  defense: Sequence
}
