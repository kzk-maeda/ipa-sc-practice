import { section, written, short, choice, blanks, type Archive } from './schema'

const four = [...'アイウエ']
const eight = [...'アイウエオカキク']
const fifteen = [...'アイウエオカキクケコサシスセソ']

export default {
  '2018-autumn-pm1': [
    {
      title: 'ソフトウェア開発', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 5, ...blanks('abcd', [...'アイウエオカキ'], 1),
          choice('2-a', '（2）あ', [...'㋐㋑㋒㋓㋔']), written('3', '（3）理由', 35)),
        section(2, 5, short('1-e', '（1）e'), short('1-f', '（1）f'), short('2-g', '（2）g　関数名')),
        section(3, 5, short('1-line', '（1）行番号'), written('1-reason', '（1）排除できない理由', 30),
          written('2-problem', '（2）問題', 25), written('2-env', '（2）開発環境', 25)),
      ],
      notes: [
        'DEPによるスタック領域の実行制限を確認。攻撃の具体的な手順やアドレスは添削対象外。',
        'eはcanary、fはASLR。メモリ保護の各機能の役割を区別する。',
        'メモリの直接操作に対する保護の限界と、SSPの適用可否がコンパイラに依存する点を区別する。',
      ],
    },
    {
      title: 'セキュリティインシデント対応', page: 6, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 11, ...blanks('abcde', fifteen)),
        section(2, 11, short('1', '（1）TCPフラグ', 8),
          written('2-a', '（2）(a) の理由', 25), written('2-b', '（2）(b) の理由', 25)),
        section(3, 11,
          { id: '1', label: '（1）該当するPCを全て選択', kind: 'multiple',
            options: ['PC101', 'PC204', 'PC301', 'PC145', 'PC277', 'PC132', 'PC105', 'PC298', 'PC321', 'PC133', 'PC340', 'PC333', 'PC104'] },
          { id: '2', label: '（2）送信元IPアドレスを全て選択', kind: 'multiple', options: eight }),
        section(4, 11, ...['①', '②'].map((label, i) =>
          ({ ...written('1-' + (i + 1), '（1）チェック内容' + label, 30), unordered: '①・②' })),
          written('2', '（2）設定', 25)),
      ],
      notes: [
        'a～eはウ・ス・セ・エ・コ。ミラーリングの帯域、VLANタグ、タップ、ARP、STIXを確認。',
        'TCPフラグはSYN+ACK。監視範囲外と宛先別件数が少ない場合を区別する。',
        '通信時刻とDHCPの割当てを照合。PC101・133・277・301・321・340、送信元はイ・オ・カ。',
        '修正プログラム適用、定義ファイル更新、感染の有無から二つ。VLANでPC間の通信を禁止する。',
      ],
    },
    {
      title: 'ソフトウェアの脆弱性対策', page: 12, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 17, written('method', '手段', 15)),
        section(2, 17, short('a', 'a　英字4字', 4)),
        section(3, 17, written('action', '指示した措置', 30)),
        section(4, 17, short('device', '調査すべき機器'), written('detail', '調査すべき内容', 30)),
        section(5, 17, short('1-b', '（1）b', 5), written('2', '（2）必要な機能', 30),
          short('3-c', '（3）c　サーバ名'), short('3-d', '（3）d　レコード名')),
      ],
      notes: [
        'NTPを用いた時刻同期。',
        'aはCVSS。脆弱性の深刻度を示す評価基準。',
        'Eサーバの隔離と待機サーバによるサービス継続の両方を確認。',
        '外部メールサーバからサイトZへの接続、Eサーバから外部メールサーバへの接続、FW1のサイトZとの通信のいずれか。該当機器又はログ管理サーバの記録と調査内容を対応させる。',
        'bは攻撃。HTTPS通信を復号する機能が必要。cは外部DNSサーバ、dはCNAME。',
      ],
    },
  ],
  '2018-autumn-pm2': [
    {
      title: 'クラウド環境におけるセキュリティ対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, short('law', '規則の略称　英字4字', 4)),
        section(2, 12, written('1', '（1）基本要件', 60),
          ...['①', '②', '③'].map((label, i) =>
            ({ ...written('2-requirement-' + (i + 1), '（2）基本要件' + label, 50), unordered: '①・②・③' })),
          written('2-service', '（2）IaaS Cのサービス仕様', 50), written('3', '（3）問題', 70)),
        section(3, 12, written('1', '（1）利便性', 30),
          { id: '2-servers', label: '（2）業務サーバを全て選択', kind: 'multiple', options: [...'㋐㋑㋒㋓㋔㋕㋖㋗㋘㋙㋚㋛'] },
          { id: '2-path', label: '（2）構成要素を全て選択', kind: 'multiple', options: [...'㋐㋑㋒㋓㋔㋕㋖㋗㋘㋙㋚㋛'] }),
        section(4, 12, ...[1, 2, 3].map(tier => choice('1-' + tier, '（1）ティア' + tier, [...'アイウ'])),
          written('2', '（2）不都合', 40),
          ...['①', '②'].map((label, i) =>
            ({ ...written('3-' + (i + 1), '（3）利点' + label, 15), unordered: '①・②', page: 13 }))),
        section(5, 13,
          ...['A①', 'A②', 'B①', 'B②', 'B③'].flatMap((label, i) => [
            choice('1-' + (i + 1) + '-client', '（1）案' + label + '　クライアント', [...'ⒶⒷⒸⒹⒺⒻⒼⒽⒾ']),
            choice('1-' + (i + 1) + '-server', '（1）案' + label + '　業務サーバ', [...'ⒶⒷⒸⒹⒺⒻⒼⒽⒾ']),
          ]),
          ...blanks('abcdefgh', eight, 2)),
      ],
      notes: [
        'EUの一般データ保護規則はGDPR。',
        'R&D情報は入退室管理下の専用室内で保管。生産系はX社の工場・データセンタへの配置、別拠点バックアップ、同じ国・地域内に複数拠点が要件。国内被災時はシンガポールで継続。NATで予約済みIPアドレスとの重複を回避。',
        '一度の認証で各システムを利用できる。業務サーバは㋑・㋒、構成要素は㋗・㋘・㋙・㋚。',
        'ティア1～3はイ・ウ・ア。標準外ソフトの脆弱性管理漏れに着目。自動化により正確かつ迅速に確認できる。',
        '案AはⒽとⒾからⒹ、案BはⒼとⒽとⒾからⒷへの各組。a～hはカ・ウ・イ・ア・オ・ク・キ・エ。',
      ],
    },
    {
      title: 'セキュリティインシデントへの対応', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 25, ...blanks('ab', [...'アイウエオカ'], 1).map(slot => ({ ...slot, unordered: 'a・b' })),
          ...blanks('cde', [...'アイウエオカキクケコサ'], 2)),
        section(2, 25, ...['f', 'g'].map(symbol => ({ ...short('1-' + symbol, '（1）' + symbol, 12), unordered: 'f・g' })),
          short('1-h', '（1）h', 12), short('2-i', '（2）i', 8), short('2-j', '（2）j', 8),
          written('3', '（3）利用方法', 35)),
        section(3, 26, { ...written('1', '（1）PCの特定方法', 60), page: 25 },
          written('2-request', '（2）HTTPリクエストによる活動', 30), written('2-response', '（2）HTTPレスポンスによる活動', 20),
          written('3-problem', '（3）問題', 40), written('3-action', '（3）措置', 30), written('4-k', '（4）k　調査内容', 40),
          short('5', '（5）失敗回数'), short('6-l', '（6）l', 8),
          short('7-line', '（7）行番号'), written('7-info', '（7）役立つ情報', 35)),
        section(4, 26, ...['ア', 'イ', 'ウ'].map((label, i) => short('1-' + (i + 1), '（1）' + label + '　日時')),
          ...blanks('mnopqrs', [...fifteen, 'タ'], 2)),
        section(5, 26, choice('issue', '課題', [...'abcd']), written('action', '措置', 25)),
      ],
      notes: [
        'a・bはエとイの順不同。c～eはケ・ウ・コ。',
        'f・gはログ取得機器とログの種類の順不同、hは保存期間。i・jはタイムゾーンの統一。平常時の通信量と比較して異常を検知する。',
        'プロキシログでサイトMへの接続元を特定。通信の向きを区別し、隔離前に通信状態をメモリダンプで保全する。kは同じ宛先に接続した他の機器の有無。失敗は7回、lはハッシュ値。28行目と送信データ量を照合。',
        'アは9月4日14時31分、イは同日14時37分、ウは9月5日10時41分。m～sはタ・コ・ソ・ケ・シ・カ・オ。',
        '課題b。インシデント対応の作業手順を文書化する。',
      ],
    },
  ],
  '2018-spring-pm1': [
    {
      title: 'ソフトウェアの脆弱性', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, ...blanks('ab', eight)),
        section(2, 7, short('hex', '16進数文字列', 14)),
        section(3, 7, choice('c', 'c　表1の記号', [...'アイウエオカキクケコサシ'])),
        section(4, 8, short('d', 'd　16進数')),
        section(5, 8, short('e', 'e　メモリ領域名')),
        section(6, 8, written('reason', '下線③の理由', 45)),
        section(7, 8, choice('f', 'f　表2の記号', eight)),
        section(8, 8, short('g', 'g　メンバ関数名')),
        section(9, 8, written('h', 'h　修正内容')),
      ],
      notes: [
        'aはカ、bはウ。バッファの境界と解放済みメモリの利用を区別する。',
        '入力値の具体例は公式解答例を参照。攻撃に使うバイト列は添削対象外。',
        '表1の記号は公式解答例を参照。攻撃用アドレスの選定は添削対象外。',
        '具体的なアドレス値は公式解答例を参照し、添削対象外とする。',
        'eはヒープ領域。',
        'データ実行防止の対象と、正規の実行コードが配置される領域の違いに着目。',
        '表2の記号は公式解答例を参照。攻撃用アドレスの選定は添削対象外。',
        'メモリ内容の意図しない出力を防ぐ観点に限定。悪用方法は添削対象外。',
        '解放後のポインタを無効化し、再利用を防ぐ。',
      ],
    },
    {
      title: '情報セキュリティ対策の強化', page: 9, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 14, short('1-a', '（1）a'), ...[...'bcd'].map(symbol => short('2-' + symbol, '（2）' + symbol + '　サーバ名'))),
        section(2, 14, written('1-e', '（1）e　通信の内容', 30),
          ...['①', '②'].map((label, i) => ({ ...written('2-' + (i + 1), '（2）問題' + label, 40), unordered: '①・②' }))),
        section(3, 14, written('1', '（1）下線②の変更点', 30), written('2', '（2）下線③の変更点', 55)),
      ],
      notes: [
        'SPFで参照されるaはx1.y1.z1.4。b～dは迷惑メール対策サーバ、Webメールサーバ、外部メールサーバ。',
        'eは外部ドメインの名前解決。無許可の外部送信、送信者詐称、マルウェア検査の欠落から二つ。',
        '運用PCも接続拒否の対象に含め、外部サイトへの接続は標準ソフトのベンダに限定する。',
      ],
    },
    {
      title: 'LAN分離', page: 15, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 21, ...blanks('ab', [...'アイウエオカ'], 1),
          ...blanks('cd', four, 2).map(slot => ({ ...slot, unordered: 'c・d' }))),
        section(2, 21, written('1', '（1）下線①の理由', 40),
          ...['e', 'f'].map(symbol => ({ ...short('2-' + symbol, '（2）' + symbol, 15), unordered: 'e・f' })),
          short('2-g', '（2）g', 15), written('2-method', '（2）方法', 30), written('3', '（3）下線②の理由', 50)),
        section(3, 21, choice('h', 'h', ['低い', '高い']), written('i', 'i', 30),
          choice('j', 'j', ['低い', '高い']), written('k', 'k', 30)),
        section(4, 21, short('l', 'l　手順', 15)),
      ],
      notes: [
        'aはウ、bはエ。c・dはアとウの順不同。リスクの影響と発生可能性を評価する。',
        'FW2が研究開発PC向け通信を禁止。e・fは利用者IDとパスワードの順不同、gはアップロード用URL。機密情報の保護と研究開発PC側からのダウンロードの必要性を確認。窃取方法は添削対象外。',
        'hは高い。経路上で感染活動を遮断できない。jは低い。FW2で遮断できる。分離後も感染の可能性は残る。',
        'lは上長の承認。認証情報が流出した場合も考慮する。',
      ],
    },
  ],
  '2018-spring-pm2': [
    {
      title: 'セキュリティ対策の評価', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, written('1', '（1）検知できない理由', 35),
          written('2', '（2）分析方法', 40), written('3', '（3）影響がある場合', 45)),
        section(2, 12, written('evidence', '機能と証跡', 70)),
        section(3, 13, ...[...'abc'].map(symbol => short('1-' + symbol, '（1）' + symbol)),
          short('1-rule', '（1）不要なルールの項番'), written('2', '（2）基準違反となる行為', 55), short('3-d', '（3）d　検出事項の番号')),
        section(4, 13, written('1-e', '（1）e　確認事項', 20),
          written('2-f', '（2）f', 30), written('3-g', '（3）g　技術的対策', 45)),
      ],
      notes: [
        'DOMベースのXSSではサーバ応答だけで差を判定できない。悪用手順は添削対象外。HttpOnly設定でCookieを使うスクリプトへの影響を確認。',
        '踏み台サーバの操作記録機能で、画面・実行コマンド・キー入力を記録する。',
        'a～cはWebAPサーバ、DBサーバ、ODBC。不要なルールは9。人事総務課職員による踏み台経由のDB共通管理者利用に着目。dは2。',
        'eは製作パートナに渡すCCI数。端末の管理とDRMサーバへの接続元を製作パートナのグローバルIPに限定する対策を確認。不正行為の手口は添削対象外。',
      ],
    },
    {
      title: 'Webサイトのセキュリティ', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 27, written('1', '（1）アクセスログに残らない場合', 35),
          written('2-a', '（2）a　確認方法', 20), short('3', '（3）認証方式', 10)),
        section(2, 28, written('b', 'b　報告内容', 50)),
        section(3, 28, ...[...'cdef'].map(symbol => short(symbol, symbol, 10))),
        section(4, 28, short('1-g', '（1）g　数値'), short('1-h', '（1）h　数値'), choice('2-i', '（2）i', four),
          written('3-j', '（3）j　操作内容', 40), written('4-k', '（4）k', 15), written('4-l', '（4）l', 20)),
        section(5, 28, written('condition', '検収条件に追加する内容', 40)),
        section(6, 28, written('improve', 'ガイド改善への利用方法', 40)),
      ],
      notes: [
        'アクセスログの記録範囲に着目。aはWebサイトYの全ファイルとの比較。SSHの公開鍵認証方式を採用。',
        'OS、ミドルウェア、WFの各名称とバージョンを報告する。',
        'c～fはディレクトリ、クロスサイト、HTTP、ジャッキング。',
        '権限の異なる利用者ごとに許可された操作の違いに着目。具体的な診断操作や入力値は添削対象外。',
        '委託先に作業の妥当性が分かる詳細なレビュー記録の提出を求める。',
        '脆弱性が混入した原因を調べ、ガイドに注意点を追記する。',
      ],
    },
  ],
} satisfies Archive
