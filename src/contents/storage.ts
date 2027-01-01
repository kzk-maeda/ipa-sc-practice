import type { Collection, ExampleTable } from './types'

function disks(caption: string, rows: string[][]): ExampleTable {
  return {
    caption,
    columns: rows[0].map((_, i) => 'ディスク' + (i + 1)),
    rows: rows.map(row => row.map(block => /^[PQ]/.test(block) ? { emphasis: block } : block)),
  }
}

export const storage: Collection = {
  slug: 'storage',
  title: 'ストレージ・可用性',
  description: '午前Ⅰ・Ⅱの関連基礎。ディスクの故障、サービスの停止、データの消失にそれぞれどう備えるかを学びます。',
  lessons: [
    {
      kind: 'article', slug: 'raid', name: 'RAIDの容量と耐障害性', group: 'ディスク構成',
      summary: '同じ文字は同じデータ、PとQは復元用の情報です。方式を切り替えて、各行のデータの置き方を見比べましょう。',
      questions: ['a1:2012:spring:5'],
      comparison: {
        title: '1台 2 TB のディスクを組み合わせると？',
        options: [
          {
            label: 'RAID 5',
            tables: [disks('4台で 6 TB ・ 任意の1台まで故障に耐える', [
              ['A', 'B', 'C', 'P₁'], ['D', 'E', 'P₂', 'F'], ['G', 'P₃', 'H', 'I'], ['P₄', 'J', 'K', 'L'],
            ])],
            text: '行ごとにパリティPを分散配置します。ディスク2が故障しても、1行目のBはA、C、P₁から復元できます。容量は (4 − 1) × 2 TB です。',
          },
          {
            label: 'RAID 6',
            tables: [disks('4台で 4 TB ・ 任意の2台まで故障に耐える', [
              ['A', 'B', 'P₁', 'Q₁'], ['C', 'P₂', 'Q₂', 'D'], ['P₃', 'Q₃', 'E', 'F'], ['Q₄', 'G', 'H', 'P₄'],
            ])],
            text: '各行に独立した2種類のパリティを置きます。故障した1台の再構築中に、もう1台が故障してもデータを復元できます。容量は (4 − 2) × 2 TB です。',
          },
          {
            label: 'RAID 10',
            tables: [disks('4台で 4 TB ・ 故障するペアに注目', [
              ['A', 'A', 'B', 'B'], ['C', 'C', 'D', 'D'],
            ])],
            text: '1・2と3・4をミラーのペアにし、ペア間でデータを分散します。1と3の故障なら読み出せますが、同じペアの2台が故障すると、そのペアのデータが失われます。',
          },
          {
            label: 'RAID 1',
            tables: [disks('2台で 2 TB ・ 1台の故障に耐える', [['A', 'A'], ['B', 'B']])],
            text: '2台に同じデータを書き込むミラーリングです。2台分の領域を使い、1台分の容量を利用できます。ファイルを消すと両方の記録が更新されます。',
          },
          {
            label: 'RAID 0',
            tables: [disks('4台で 8 TB ・ 冗長性なし', [['A', 'B', 'C', 'D'], ['E', 'F', 'G', 'H']])],
            text: 'ストライピングで複数台に分散して並列に読み書きします。すべての容量を使えますが、1台でも故障するとデータ全体がそろいません。',
          },
        ],
      },
      sections: [
        { heading: '実効容量を数える', text: '1行の中でパリティと複製を除いたデータの個数に、1台分の容量を掛けます。上の例では全ディスクが同容量で、管理領域と待機用の予備ディスクを除いて考えています。' },
        { heading: '障害時に残るデータを追う', text: '縦に1列を隠し、各行を復元できるか確認します。RAID 5の復元用情報は合計で1台分ですが、特定の1台に集中させず、各ディスクに分散します。' },
      ],
      takeaway: '台数、1台の容量、故障の組合せを順に確認します。過去の状態に戻すには別途バックアップが必要です。',
      related: [{ slug: 'backup', label: 'バックアップから復旧する手順を見る' }],
      quiz: { question: '同容量の4台で構成し、どの2台が同時に故障してもデータを復元できるのは？', options: ['RAID 10', 'RAID 6'], answer: 1, why: 'RAID 6では各行に2台分の復元情報を持ちます。RAID 10は同じミラーペアを同時に失うと復元できません。' },
      sources: [{ title: 'Red Hat Enterprise Linux 9 — Managing RAID', url: 'https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/managing-raid_managing-storage-devices' }],
    },
    {
      kind: 'article', slug: 'availability', name: '直列・並列構成の稼働率', group: '信頼性設計',
      summary: '稼働率99％の装置が2台。片方が止まったとき、利用者は処理を続けられるでしょうか。',
      questions: ['a1:2021:spring:5', 'a1:2018:spring:5', 'a1:2017:spring:5'],
      sections: [
        { heading: '両方が必要な直列構成', text: '受付と処理の2台がともに動くことが必要です。各装置の稼働状態が独立なら、0.99 × 0.99 ＝ 0.9801、つまり98.01％です。' },
        { heading: 'どちらかで足りる並列構成', text: '1台で全処理を引き受け、切替えも必ず成功するなら、停止は両方が止まる場合だけです。1 − (1 − 0.99)² ＝ 0.9999、つまり99.99％です。' },
        { heading: '共通部分を最後に戻す', text: '並列の2台が稼働率99％の電源を共有すると、電源停止で両方が使えません。電源と各装置の故障が独立なら全体は 0.99 × 0.9999 ＝ 0.989901、つまり98.9901％です。' },
      ],
      takeaway: '構成図で必ず通る箇所を丸で囲みます。共有電源や共通回線の故障はまとめて1回だけ数えます。',
      related: [{ collection: 'foundations', slug: 'availability', label: 'MTBF・MTTRと停止時間を復習する' }],
      quiz: { question: '独立に稼働する90％の装置2台のうち1台で足り、切替えが確実なら稼働率は？', options: ['99％', '81％'], answer: 0, why: '同時に使えない確率は0.1 × 0.1 ＝ 0.01です。これを1から引きます。' },
    },
    {
      kind: 'article', slug: 'backup', name: 'バックアップとRPO・RTO', group: '事業継続',
      summary: '金曜の朝に障害が起きました。木曜夜の状態を復元するにはどの世代が必要でしょうか。',
      questions: ['a2:2021:spring:24', 'a2:2019:spring:24'],
      sections: [
        { heading: '日曜の夜にフルバックアップ', text: '毎晩、直前のバックアップからの変更を取る増分方式なら、日曜の全量と月曜から木曜の増分を順番に適用します。直近の全量からの変更を取る差分方式なら、日曜の全量と木曜の差分で足ります。' },
        { heading: '失える時間と止められる時間', text: '金曜9時に障害が起き、木曜23時までしか戻せなければ、失う更新は最大10時間分です。目標復旧時点（RPO）が1時間前なら、より細かな間隔のログ保存などが必要です。目標復旧時間（RTO）が2時間なら、金曜11時までの業務再開を目指します。' },
        { heading: '復元できることを確かめる', text: '運用中の権限で書き換えられない世代を確保します。隔離した環境で復元し、データの整合性の確認と業務再開までに要した時間を測って、目標との差を確かめます。' },
      ],
      takeaway: 'RPOは障害から過去へ、RTOは障害から将来へ。時系列に書き込むと取り違えを防げます。',
      related: [{ collection: 'database', slug: 'recovery', label: 'データベースのログを使う復旧を見る' }],
      quiz: { question: '日曜に全量、月曜から木曜まで毎晩差分を取得。木曜夜の状態を戻すのに必要なのは？', options: ['日曜と木曜', '木曜だけ'], answer: 0, why: '木曜の差分には日曜以降の変更分が入ります。変わらなかったデータは日曜の全量から戻します。' },
      sources: [{ title: 'NIST SP 800-34 Rev. 1 — 情報システムの緊急時対応計画', url: 'https://csrc.nist.gov/pubs/sp/800/34/r1/final' }],
    },
  ],
}
