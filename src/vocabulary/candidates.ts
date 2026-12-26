import type { Item } from '../corpus/catalog'
import { extract, identify } from './catalog'
import { concept, type WordFields } from './store'

// Reviewed topics by stable item ID. Do not infer the main concept from distractors.
const topics = new Map<string, string[]>()
function index(form: string, terms: string[]) {
  terms.forEach((term, i) => topics.set(form + ':' + (i + 1), term.split('・')))
}
index('a1:2025:autumn', [
  'M/M/1', '偽陽性率・ROC曲線', '線形探索', 'VLIW', 'キャパシティプランニング',
  'LRU', '立上り検出', 'BASE・結果整合性', 'ビュー', '伝送速度',
  'リバースプロキシ', 'サイバーキルチェーン', 'コードサイニング証明書', '真正性・信頼性', 'DKIM',
  'オブジェクト図', '著作者人格権', 'タックマンモデル', '工数', '問題管理',
  '監査人の独立性', 'コントロール', 'プログラムマネジメント', 'SOA', 'PBP法',
  'BSC・戦略マップ', '市場浸透戦略', 'MES', '限界利益', '意匠法',
])
index('a1:2025:spring', [
  '二分法', '過学習・データ拡張', 'スタック', 'クロック周期・CPI', '稼働率・MTBF・MTTR',
  'LRU', '間欠動作', 'SVG', '第3正規形', '外部キー・参照制約',
  'PoE', 'CRYPTREC', 'SBOM', 'OSコマンドインジェクション', 'VPN',
  'デザインレビュー', 'スプリントレビュー', 'EVM・CPI・SPI', 'クラッシング', 'SLA・サービス可用性',
  'ウォークスルー法', '監査手続', 'DX認定制度', 'プロビジョニング', '準委任契約',
  'PPM', 'エッジAI', 'マシンビジョン', '変動費率', '著作権',
])
index('a2:2025:autumn', [
  'CRYPTREC・推奨候補暗号リスト', 'Pass the Hash', 'PQC', 'RA', 'モデルインバージョン',
  'XMLデジタル署名', 'SYN/ACK', 'ドメインフロンティング', 'ワンタイムパッド', '虹彩認証',
  'Identity Proofing', 'MITRE・CVE', 'PSIRT', 'UEBA', 'CSPM',
  'CSRF・XSS', 'IEEE 802.1X', 'Ajax', 'OSPF・RIP-2', 'HTTPステータスコード',
  'コミット', 'トップダウンテスト', '著作権', 'サービス可用性', 'リスク・アプローチ',
])

export type Candidate = WordFields & { location: string }
export function candidate(item: Item, word: ReturnType<typeof identify>, location: string, importance = 0): Candidate {
  const category = word.category === 'unclassified' && item.format === 'text' ? item.category : word.category
  const reason = ['', '選択肢・解説で言及', '設問の前提となる用語', 'この問題の主題'][importance]
  return { ...word, category, location, importance, reason, definition: '', tip: '' }
}

export function candidates(item: Item) {
  if (item.format !== 'text') return []
  const found = new Map<string, Candidate>()
  const context = item.title + ' ' + item.prompt + ' ' + item.explanation
  function add(word: ReturnType<typeof identify>, location: string, importance: number) {
    const id = concept(word)
    if (!found.has(id)) found.set(id, candidate(item, word, location, importance))
  }
  for (const primary of topics.get(item.id) ?? []) add(identify(primary, '', context), '主題', 3)
  for (const word of extract([item.prompt, item.detail, item.figure?.caption].join(' '), context)) add(word, '問題文', 2)
  for (const word of extract(item.options.join(' '), context)) add(word, '選択肢', 1)
  for (const word of extract(item.explanation, context)) add(word, '解説', 1)
  return [...found.values()].slice(0, 24)
}
