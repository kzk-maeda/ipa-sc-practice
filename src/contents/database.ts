import type { Collection, ExampleTable } from './types'

const lines: ExampleTable = {
  caption: '注文明細', columns: ['注文ID', '商品ID', '数量'],
  rows: [['01', 'A', '2'], ['01', 'B', '1'], ['02', 'A', '3']],
}
const products: ExampleTable = {
  caption: '商品', columns: ['商品ID', '商品名'], rows: [['A', 'ペン'], ['B', 'ノート']],
}

export const database: Collection = {
  slug: 'database',
  title: 'データベース',
  description: '午前Ⅰ・Ⅱの関連基礎。受注データを使って、表の分け方、SQLの結果、同時更新や障害時の動きを追います。',
  lessons: [
    {
      kind: 'article', slug: 'normalization', name: 'DBの正規化と関数従属', group: '関係設計',
      summary: '同じ顧客が2回注文しました。顧客名を直すとき、何行を更新すればよいかを比べます。1注文で同じ商品は1行にまとめます。',
      questions: ['a1:2025:spring:9', 'a1:2022:spring:8', 'a1:2013:autumn:10'],
      comparison: {
        title: '同じ注文を三つの正規形で比較',
        options: [
          {
            label: '第1正規形',
            tables: [{
              caption: '受注明細', columns: ['注文ID', '商品ID', '数量', '商品名', '顧客ID', '顧客名'],
              rows: [['01', 'A', '2', 'ペン', 'C1', '青木'], ['01', 'B', '1', 'ノート', 'C1', '青木'], ['02', 'A', '3', 'ペン', 'C1', '青木']],
            }],
            text: '1セルに商品を列挙せず、明細ごとに1行にします。注文IDと商品IDの組で1行が決まります。青木さんの氏名は3行に重複し、更新漏れが起こり得ます。',
          },
          {
            label: '第2正規形',
            tables: [lines, products, {
              caption: '注文', columns: ['注文ID', '顧客ID', '顧客名'], rows: [['01', 'C1', '青木'], ['02', 'C1', '青木']],
            }],
            text: '商品IDだけで決まる商品名は商品表へ、注文IDだけで決まる顧客情報は注文表へ移します。数量はキー全体で決まります。まだ顧客名は2行に残っています。',
          },
          {
            label: '第3正規形',
            tables: [lines, products,
              { caption: '注文', columns: ['注文ID', '顧客ID'], rows: [['01', 'C1'], ['02', 'C1']] },
              { caption: '顧客', columns: ['顧客ID', '顧客名'], rows: [['C1', '青木']] },
            ],
            text: '注文ID → 顧客ID → 顧客名という推移的な従属を分けます。氏名を変えるときに更新するのは顧客表の1行だけです。元の明細はIDで結合して取り出せます。',
          },
        ],
      },
      sections: [
        { heading: '何が決まるかを業務ルールで考える', text: 'Xが同じなら必ずYも同じとき、X → Yと書き、YはXに関数従属するといいます。この例では1注文は1顧客に属し、顧客IDで現在の顧客名が決まります。たまたま全行が同じ顧客でも、商品IDから顧客IDが決まるとはいえません。' },
        { heading: '第2正規形と第3正規形の境目', text: '第2正規形では候補キーの一部だけに従属する非キー属性を分けます。第3正規形では、さらに候補キーから別の非キー属性を経由して決まる非キー属性を分けます。非キー属性はどの候補キーにも含まれない属性です。' },
      ],
      takeaway: '候補キーを先に書き、各属性を決める最小の組を探します。分割後にどの列で結合できるかまで確認しましょう。',
      related: [{ slug: 'keys', label: '候補キーと外部キーを確認する' }],
      quiz: { question: '注文IDが唯一の候補キーで、注文ID → 顧客ID → 顧客名が成り立つ表。顧客だけの表を設ける理由は？', options: ['部分関数従属をなくす', '推移的関数従属をなくす'], answer: 1, why: '顧客名は顧客IDを経由して決まります。注文表から顧客名を分け、顧客IDで参照します。' },
      sources: [{ title: 'Microsoft Learn — データベースの正規化の基本', url: 'https://learn.microsoft.com/ja-jp/office/troubleshoot/access/database-normalization-description' }],
    },
    {
      kind: 'article', slug: 'keys', name: '候補キー・主キー・外部キー', group: '関係設計',
      summary: '注文01に二つの商品があるとき、明細を一つだけ特定するには何が要るでしょうか。',
      questions: ['a1:2014:autumn:9', 'a1:2025:spring:10', 'a2:2024:autumn:21'],
      sections: [
        { heading: '一意性と最小性', text: '同じ注文で同一商品を1行にまとめるなら、注文IDと商品IDの組が明細を特定します。片方を外すと特定できません。このように最小の組が候補キーです。数量まで含めた組は一意でも最小ではありません。' },
        { heading: '表同士の約束を守る', text: '候補キーから選んだ主キーには重複もNULLも許されません。明細の注文IDを注文表への外部キーにすると、存在しない注文IDを明細に入れられません。任意の参照でNULLも禁止したい場合はNOT NULLを指定します。' },
        { heading: '親を削除したときの違い', text: '注文を削除するとき、参照する明細があるとRESTRICTは削除を拒否し、ON DELETE CASCADEは対応する明細も削除します。明細を1行削除しても、注文へ逆向きには連鎖しません。' },
      ],
      takeaway: '参照される親と参照する子を矢印で結び、削除がどの表から始まるかを読みます。',
      quiz: { question: '明細の注文IDにON DELETE CASCADEを指定。注文01を削除すると？', options: ['注文01の明細も消える', '商品表の対象商品も消える'], answer: 0, why: '注文01を参照する子の明細が対象です。明細が参照している商品自体は残ります。' },
      sources: [{ title: 'PostgreSQL — 主キー・外部キーと制約', url: 'https://www.postgresql.org/docs/current/ddl-constraints.html' }],
    },
    {
      kind: 'article', slug: 'joins', name: '外部結合とNULLの判定', group: 'SQL',
      summary: '未注文の商品も一覧に残し、注文件数を0と表示するにはどうすればよいでしょうか。',
      questions: ['a2:2022:autumn:21', 'a2:2025:spring:21'],
      sections: [
        { heading: '結合結果の行を数える', text: '商品Aに明細が2件、商品Bには0件とします。商品を左に置き商品IDで内部結合するとAの2行だけです。左外部結合（LEFT JOIN）なら、右側の明細列をNULLで補ったBの1行も残ります。' },
        { heading: '行数と値の数を区別する', text: '商品ごとにまとめると、BのCOUNT(*)は補った行も数えるので1です。COUNT(明細.注文ID)ならNULLを数えないので0になります。注文IDは元の明細では必ず値を持つ前提です。' },
        { heading: '明細が存在しない商品だけを探す', text: '左外部結合した後に明細.注文ID IS NULLで絞ります。商品ごとに、同じ商品IDを持つ明細が1行もないことをNOT EXISTSで表すこともできます。' },
      ],
      takeaway: 'ONは結合相手を選び、WHEREは結合後の行を絞ります。右表の数量が正という条件をWHEREに置くと、NULLで補った行は落ちます。',
      quiz: { question: '商品Aに2明細、商品Bに0明細。商品を左にして左外部結合した直後の行数は？', options: ['2行', '3行'], answer: 1, why: 'Aの2行に、Bの明細列をNULLにした1行が加わります。' },
      sources: [{ title: 'PostgreSQL — テーブルの結合', url: 'https://www.postgresql.org/docs/current/tutorial-join.html' }],
    },
    {
      kind: 'article', slug: 'transactions', name: 'トランザクションとACID', group: '同時実行と回復',
      summary: '注文の登録と在庫の減算を一つの処理として扱い、片方だけが残ることを防ぎます。',
      questions: ['a1:2022:autumn:10', 'a1:2019:spring:9', 'a1:2015:spring:9'],
      sections: [
        { heading: '失敗したときの原子性と、守るべき一貫性', text: '注文を追加した後で在庫不足が分かったら、トランザクション全体をロールバックします。全て実行するか全て取り消すのが原子性（A）です。処理の前後で在庫数が負にならないなどの制約を守る性質が一貫性（C）です。' },
        { heading: '並行処理と障害を考える', text: '隔離性（I）は他のトランザクションから途中経過や変更がどう見えるかに関わります。選んだ分離レベルで許される現象を確認します。耐久性（D）はコミットされた結果が障害後も残る性質です。' },
      ],
      takeaway: '途中失敗、制約違反、並行実行、確定後の障害のどれが題材かを探します。',
      related: [{ slug: 'locking', label: '同時更新とロックの関係を見る' }],
      quiz: { question: '在庫の更新に失敗して注文の追加も取り消しました。直接関わる性質は？', options: ['原子性', '耐久性'], answer: 0, why: '二つの更新をまとめ、片方だけが残らないようにしています。' },
      sources: [{ title: 'PostgreSQL — トランザクション', url: 'https://www.postgresql.org/docs/current/tutorial-transactions.html' }],
    },
    {
      kind: 'article', slug: 'locking', name: '排他制御とデッドロック', group: '同時実行と回復',
      summary: '二つの処理が別々の商品を先に確保したとき、待ち合わせが解けなくなる条件を追います。',
      questions: ['a2:2021:spring:21', 'a1:2018:autumn:10', 'a1:2017:spring:8'],
      sections: [
        { heading: '一方向の待ち', text: '処理Xが在庫Aの行を更新して排他ロックを保持します。処理Yも同じ行を更新しようとすると、Xがロックを解放するまで待ちます。Xが進めるなら待ちは解消できます。' },
        { heading: '待ちが輪になるとき', text: 'XがAを、YがBを保持したまま、XはBを、YはAを要求します。待つ側から相手へ矢印を引くとX → Y → Xと一周し、互いに先へ進めません。これがデッドロックです。' },
        { heading: '取得順をそろえる', text: 'どちらもA、Bの順にロックするなら、後から来た処理はBを持つ前にAで待ちます。DBがデッドロックを検出して片方を中止した場合は、必要に応じてトランザクション全体を再実行します。' },
      ],
      takeaway: '時刻順に、保持中の資源と次に待つ資源を分けて書き出します。',
      quiz: { question: 'XとYがともにA、Bの順で排他ロックを取ると、上の循環待ちは？', options: ['必ず起こる', '起こらない'], answer: 1, why: 'Aを確保できない側はBを先に保持できないので、相互に待つ関係が成立しません。' },
      sources: [{ title: 'PostgreSQL — 明示的ロックとデッドロック', url: 'https://www.postgresql.org/docs/current/explicit-locking.html' }],
    },
    {
      kind: 'article', slug: 'recovery', name: '更新ログと障害回復', group: '同時実行と回復',
      summary: 'バックアップ取得後の確定済み注文をどこまで戻せるか、更新ログを時系列に並べます。',
      questions: ['a2:2025:autumn:21', 'a1:2023:autumn:9', 'a1:2022:autumn:9', 'a1:2019:autumn:9'],
      sections: [
        { heading: 'コミットをどこで確定するか', text: 'ログ先行書込み（WAL）では、データページを永続化する前に対応するログを永続化します。通常の同期コミットでは、コミット記録までを永続化すれば、全データページの書出しを待たずに完了を通知できます。' },
        { heading: '媒体が壊れたら時点を進める', text: '0時のバックアップ、9時と10時の確定済み注文、11時の媒体故障を考えます。別の媒体に残したログが10時まで連続していれば、バックアップを戻してログを順に適用し、10時の状態まで進められます。これがロールフォワードです。' },
        { heading: '確定していない更新を区別する', text: '回復後の業務データには、未確定の更新を反映しません。チェックポイントは再起動時にログを読み直す範囲を短くするための目印で、媒体故障に備えるバックアップも別に必要です。' },
      ],
      takeaway: '時系列にはログの保存先と、最後にコミットできた時刻も書き込みます。',
      related: [{ collection: 'storage', slug: 'backup', label: '復旧目標とバックアップの関係を見る' }],
      quiz: { question: '全量バックアップに更新ログを適用して確定済みの状態まで進める操作は？', options: ['ロールバック', 'ロールフォワード'], answer: 1, why: 'ロールバックは処理を取り消す操作です。ログを順に再適用して時点を進めるのがロールフォワードです。' },
      sources: [{ title: 'PostgreSQL — 継続的アーカイブと時点指定リカバリ', url: 'https://www.postgresql.org/docs/current/continuous-archiving.html' }],
    },
  ],
}
