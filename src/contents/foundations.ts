import type { Collection } from './types'

export const foundations: Collection = {
  slug: 'foundations',
  title: '過去問でつなぐ基礎知識',
  description: '異なる出題で繰り返し問われる考え方を、短い具体例で復習します。',
  lessons: [
    {
      kind: 'article', slug: 'replacement', name: 'LRUとFIFOの違い',
      summary: '同じ参照列で、追い出すページがいつ変わるかを追います。',
      questions: ['a1:2025:spring:6', 'a1:2025:autumn:6'],
      sections: [
        { heading: '何を古いとみなすか', text: 'LRUは最後に参照した時刻、FIFOは読み込んだ時刻を比べます。既にあるページを参照したとき、LRUではそのページを最近使った側へ移し、FIFOでは順序を保ちます。' },
        { heading: '古い順に並べる', text: '3枠にA、B、Cを順に入れてからAを参照します。古い順に書くとLRUはB、C、A、FIFOはA、B、Cです。次にDを読むと、LRUではB、FIFOではAが外れます。メモリ上の番地と古い順を別に記録しましょう。' },
      ],
      quiz: { question: '3枠でA、B、C、A、Dと参照した後、FIFOで残っているのは？', options: ['A、C、D', 'B、C、D'], answer: 1, why: 'Aを再参照しても読み込み順は変わらないので、先頭のAが外れます。' },
    },
    {
      kind: 'article', slug: 'availability', name: '稼働率と停止時間',
      summary: '稼働率の式と、サービスの測定対象時間の違いを理解します。',
      questions: ['a1:2025:spring:5', 'a1:2025:spring:20', 'a2:2025:autumn:24'],
      sections: [
        { heading: '故障と修理を繰り返す機器', text: '平均故障間隔（MTBF）と平均修理時間（MTTR）から、稼働率を MTBF ÷ (MTBF ＋ MTTR) で求めます。平均99時間動き、修理に1時間かかる場合は99％です。' },
        { heading: 'サービスの合意条件', text: 'SLAでは、測定の対象時間と停止の定義を先に確認します。計画停止を対象外にする契約なら、その時間を分母からも除外します。' },
      ],
      quiz: { question: '計画停止を除いた対象時間が200時間、対象内の停止が2時間なら稼働率は？', options: ['99％', '98％'], answer: 0, why: '稼働した198時間を対象の200時間で割ります。' },
    },
    {
      kind: 'article', slug: 'cryptrec', name: 'CRYPTREC暗号リストの区分',
      summary: '電子政府での利用目的と採用状況から三つの区分を見分けます。',
      questions: ['a1:2025:spring:12', 'a2:2025:autumn:1'],
      sections: [
        { heading: '推奨と推奨候補', text: '電子政府推奨暗号リストは、安全性と実装性能の確認に加え、市場での利用実績なども踏まえて利用を推奨する技術を挙げます。推奨候補は、今後推奨の対象になり得る技術です。' },
        { heading: '既存システムとの互換性', text: '運用監視暗号リストは、互換性維持のために継続利用を容認する技術を扱います。個別の掲載技術や利用条件は改定されるため、問題が指定する版を確認しましょう。' },
      ],
      sources: [{ title: 'CRYPTREC 暗号リスト', url: 'https://www.cryptrec.go.jp/list.html' }],
      quiz: { question: '既存システムとの互換性維持が目的の区分は？', options: ['推奨候補暗号リスト', '運用監視暗号リスト'], answer: 1, why: '推奨候補は将来の採用候補をまとめたものです。' },
    },
    {
      kind: 'article', slug: 'audit', name: '監査でのリスク評価と証拠の確認',
      summary: '重点を置く業務の選定から、統制が機能していることの確認までを整理します。',
      questions: ['a1:2025:spring:21', 'a1:2025:spring:22', 'a1:2025:autumn:22', 'a2:2025:autumn:25'],
      sections: [
        { heading: '調べる対象を決める', text: '業務への影響や問題が起きる可能性を評価し、監査の重点と手続を決めます。例えば高額な支払の承認漏れが心配なら、権限の分離と承認記録が調査対象になります。' },
        { heading: '設計と運用を分ける', text: '取引を開始から記録までたどるウォークスルーで、担当者と統制の位置を把握します。期間を通じて承認が行われたかは、複数の取引を抽出して証拠を確認します。' },
      ],
      quiz: { question: '実際の承認の有無を調べるのに適した資料は？', options: ['各取引の承認ログ', '承認手順を記した規程だけ'], answer: 0, why: '規程は定められた手順を示し、ログは実際の運用を確認する証拠になります。' },
    },
  ],
}
