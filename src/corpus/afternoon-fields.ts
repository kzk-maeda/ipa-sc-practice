// IPA 2025年の問題冊子と解答例（afternoon-sources.json）を照合。
// ID は年度・期と問番号の中で固定。表示順や文言を変えても保存済み答案のキーを変えない。
export type AnswerField = {
  id: string
  label: string
  page: number
  kind: 'short' | 'written' | 'single' | 'multiple'
  options?: string[]
  limit?: number
  unordered?: string
  cell?: { row: string; column: string }
}
export type AnswerSection = { number: number; fields: AnswerField[] }

type Slot = Omit<AnswerField, 'page'> & { page?: number }
function section(number: number, page: number, ...slots: Slot[]): AnswerSection {
  return { number, fields: slots.map(slot => ({ page, ...slot, id: 's' + number + '-' + slot.id })) }
}
function written(id: string, label: string, limit?: number): Slot {
  return { id, label, kind: 'written', limit }
}
function short(id: string, label: string, limit?: number): Slot {
  return { id, label, kind: 'short', limit }
}
function choice(id: string, label: string, options: string[]): Slot {
  return { id, label, kind: 'single', options }
}
function blanks(symbols: string, options: string[], part?: number): Slot[] {
  return [...symbols].map(symbol => choice(part ? part + '-' + symbol : symbol,
    part ? '（' + part + '）' + symbol : symbol, options))
}

const four = [...'アイウエ']
const ten = [...'アイウエオカキクケコ']
const permissionRows = [
  ['general', '総務部総務課'], ['it', '総務部情報システム課'], ['sales', '営業部'],
  ['design', '製造部設計課'], ['production', '製造部製造課'], ['quality', '製造部品質保証課'],
]
const permissions = permissionRows.flatMap(([key, team]) =>
  [['read', '読込'], ['write', '書込'], ['change', '権限変更']].map(([action, title]) =>
    ({ ...choice('2-' + key + '-' + action, '（2）' + team + '・' + title, ['○', '×']),
      cell: { row: team, column: title } })))

const autumn: Record<number, AnswerSection[]> = {
  1: [
    section(1, 7, ...blanks('ab', ['できる', 'できない'])),
    section(2, 7,
      short('1', '（1）機能名'), short('2-c', '（2）c'), short('3-d', '（3）d'),
      ...[...'efg'].map(symbol => short('4-' + symbol, '（4）' + symbol)),
      written('5', '（5）工夫の内容')),
    section(3, 7, written('1-h', '（1）h'), short('2-i', '（2）i'), written('3', '（3）処理の内容')),
    section(4, 7, written('j', 'j　検査方法')),
  ],
  2: [
    section(1, 14, { id: 'symbols', label: '該当する記号を全て選択', kind: 'multiple', options: [...'アイウエオカ'] }),
    section(2, 14, written('method', '下線①')),
    section(3, 14,
      written('1-i', '（1）(i) と (ii) の間'), written('1-vi', '（1）(vi) と (vii) の間'),
      short('2-a', '（2）a'), written('3', '（3）対策')),
    section(4, 14, written('1', '（1）問題点'),
      ...blanks('bcde', four, 2), ...blanks('あい', [...'オカキク'], 2),
      written('3', '（3）根拠'), written('4', '（4）ファイルの内容')),
  ],
  3: [
    section(1, 24, short('1-a', '（1）a　英字', 10), short('2-b', '（2）b　英字', 5), short('2-c', '（2）c　英字', 5)),
    section(2, 24, ...blanks('de', ['ア', 'イ'])),
    section(3, 24, written('setting', '設定内容')),
    section(4, 24, written('1-f', '（1）f'), { ...written('2', '（2）追加する宛先'), page: 25 }),
    section(5, 25, written('1-g', '（1）g'), written('2', '（2）施策')),
  ],
  4: [
    section(1, 34, short('a', 'a', 5), short('b', 'b', 5)),
    section(2, 34, short('1-c', '（1）c'),
      ...['d', 'e'].map(symbol => ({ ...short('1-' + symbol, '（1）' + symbol), unordered: 'd・e' })),
      ...permissions),
    section(3, 34, written('f', 'f　対策と導入箇所'), written('g', 'g　対策と導入箇所')),
    section(4, 35, written('1-h', '（1）h　仕組み'), written('1-i', '（1）i　手順'),
      written('2-j', '（2）j　シナリオ'), written('2-k', '（2）k　仕組み'), written('2-l', '（2）l　手順')),
  ],
}

const spring: Record<number, AnswerSection[]> = {
  1: [
    section(1, 8, written('1', '（1）考え方'), written('2', '（2）明記すべき事項', 50)),
    section(2, 8, written('1', '（1）配置方法'), written('2', '（2）変更内容'),
      short('3-number', '（3）項番'), written('3-change', '（3）修正内容')),
    section(3, 8, ...four.map(symbol => short('1-' + symbol, '（1）' + symbol + '　項番')),
      ...[...'abc'].map(symbol => written('2-' + symbol, '（2）' + symbol))),
    section(4, 8, written('reason', '理由')),
    section(5, 9, short('1-d', '（1）d'), written('2-a', '（2）あ　利点', 40), written('2-i', '（2）い　利点', 40)),
  ],
  2: [
    section(1, 18, ...blanks('abcde', four)),
    section(2, 18, ...['f', 'g'].map(symbol => ({ ...written(symbol, symbol, 20), unordered: 'f・g' }))),
    section(3, 18, choice('1', '（1）h～k の組合せ', four), written('2', '（2）検知方法'), written('3', '（3）対策', 20)),
    section(4, 18, written('1-wa', '（1）WA-1 の根拠'), written('1-wb', '（1）WB-1 の根拠'), choice('2', '（2）項番', [...'123456'])),
    section(5, 19, written('1-current', '（1）現状値', 40), written('1-epss', '（1）EPSS 値', 40),
      written('2-l', '（2）l', 15), written('3', '（3）理由', 30)),
    section(6, 19, ...blanks('mnopqrst', [...'SABC'])),
  ],
  3: [
    section(1, 27, written('1', '（1）下線①'), written('2', '（2）下線②'), written('3', '（3）下線③'),
      { ...written('4', '（4）下線④'), page: 28 }),
    section(2, 28, short('1', '（1）値'), ...blanks('abcdefgh', ten, 2), written('3', '（3）設定内容')),
    section(3, 28, choice('i', 'i', [...'あいうえお'])),
    section(4, 28, written('1', '（1）問題点', 20), written('2', '（2）機能')),
  ],
  4: [
    section(1, 36, short('server', 'サーバ名'), written('change', '変更内容', 30)),
    section(2, 36, ...['a', 'b'].map(symbol => ({ ...written('1-' + symbol, '（1）' + symbol, 30), unordered: 'a・b' })),
      short('2-c', '（2）c　英字', 10), ...blanks('あいう', [...'XYZ'], 3), ...blanks('defgh', ten, 4)),
    section(3, 36, written('1', '（1）下線②', 40), written('2', '（2）下線③', 40),
      written('3-yes', '（3）する場合', 35), written('3-no', '（3）しない場合', 35)),
    section(4, 36, short('1', '（1）バージョン番号', 4), { ...choice('2', '（2）記号', four), page: 37 },
      { ...written('3', '（3）条件', 20), page: 37 }, { ...written('4-1', '（4）項番1', 60), page: 37 },
      { ...written('4-2', '（4）項番2', 40), page: 37 }),
  ],
}

const sheets: Record<string, Record<number, AnswerSection[]>> = { '2025-autumn': autumn, '2025-spring': spring }
export function sectionsFor(paper: string, number: number): AnswerSection[] {
  return sheets[paper][number]
}
