import { section, written, short, choice, blanks, type Archive } from './schema'

const four = [...'アイウエ']
const six = [...'アイウエオカ']
const logColumns = [
  'イベントの発生日時', '送受信メールの送信元メールアドレス', '送受信メールの宛先メールアドレス',
  'メール全体のサイズ', '添付ファイルの名称', '添付ファイルのサイズ',
  'アクセスされたファイルのパス名', 'アクセス元のIPアドレス', '読込み書込みの種別',
  'アクセス先のURL', '転送したデータのサイズ', 'アップロードされたファイルのサイズ',
]

export default {
  '2022-autumn-pm1': [
    {
      title: 'IoT製品の開発', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 6, short('1-a', '（1）a', 15), choice('2-b', '（2）b', four),
          written('3', '（3）下線①', 30), written('4', '（4）実装', 40), short('5-c', '（5）c', 10)),
        section(2, 6, written('d', 'd', 35)),
        section(3, 7, written('1', '（1）下線③', 50), short('2-e', '（2）e', 15)),
        section(4, 7, choice('a', '脆弱性A', six), choice('b', '脆弱性B', six)),
      ],
      notes: [
        'aはDNSキャッシュポイズニング、bはエ、cはコードサイニング。サーバ証明書を検証し、接続先がWサーバであると確認する。',
        '利用者の入力をシェルに渡さず、安全なライブラリ関数を使う観点で確認。',
        'CSRF対策では、セッションに結び付いた推測困難なトークンを検証する。攻撃の手順は添削対象外。',
        '脆弱性Aはア、Bはオ。入力の扱いとリクエストの正当性を区別する。',
      ],
    },
    {
      title: '脆弱性に起因するセキュリティインシデントへの対応', page: 8, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 13, choice('a', 'a　IPアドレス', ['a1.b1.c1.d1', 'a2.b2.c2.d2', 'a3.b3.c3.d3'])),
        section(2, 13, written('1', '（1）理由', 40), short('2-b', '（2）b　時刻'), short('2-c', '（2）c　時刻'),
          ...[...'def'].map(key => short('2-' + key, '（2）' + key))),
        section(3, 13, written('1', '（1）下線②', 40), written('2', '（2）下線③', 40)),
        section(4, 13, short('g', 'g　アクセス元'), short('h', 'h　許可リスト'), short('i', 'i　拒否リスト')),
      ],
      notes: [
        '表4の宛先からa3.b3.c3.d3を特定。',
        'runの親プロセスがTソフトであることを示す。起動順だけでは不十分。bとcは13:04:32と13:05:50、dはa8.b8.c8.d8、eはLDAP、fはJExp。',
        'ログに出力される文字列の範囲と、会員サーバから外部へのLDAP通信が許可されていない点を確認。',
        '予約サーバからの通信はSNS投稿用のサーバのURLだけを許可し、ほかを全て拒否。',
      ],
    },
    {
      title: 'オンラインゲーム事業者でのセキュリティインシデント対応', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 19, short('1-a', '（1）a　番号'), written('2', '（2）下線①', 30), short('3-b', '（3）b', 15),
          short('4', '（4）攻撃の名称')),
        section(2, 19, written('1', '（1）情報', 25), written('2', '（2）対処', 25)),
        section(3, 19, short('1-c', '（1）c　IPアドレス'), choice('2-d', '（2）d', four),
          written('3', '（3）有効でない場合', 25), choice('4-e', '（4）e', [...'アイウエオカキ'])),
      ],
      notes: [
        'aは376、bは一時ディレクトリ内のログ、（4）はゼロデイ攻撃。コンテナ内での異常の経緯を確認。',
        'レジストリサーバに固有のレスポンスヘッダに着目。上書きされたイメージを削除する。',
        'cはa3.b3.c3.d3、dはエ。IPアドレスによる制限の限界を確認。eはオで、イメージを登録するソースコードサーバにも注意。',
      ],
    },
  ],
  '2022-autumn-pm2': [
    {
      title: '脅威情報調査', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 13, choice('1', '（1）マルウェアの種類', [...'アイウエオ']), short('2', '（2）変更されるもの', 15),
          written('3', '（3）解析環境の違い', 20)),
        section(2, 13, ...blanks('abcd', four)),
        section(3, 13, choice('1-e', '（1）e　項番', [...'123']), ...blanks('fghi', four, 2),
          ...blanks('jklmno', four, 3).map(slot => ({ ...slot, page: 14 }))),
        section(4, 14, written('1', '（1）処理', 20), written('2', '（2）機能', 40), choice('3-p', '（3）p', four),
          written('4', '（4）下線⑥', 40)),
        section(5, 14, written('1', '（1）状態', 30), written('2-q', '（2）q　改善提案', 25)),
      ],
      notes: [
        '（1）はエ。C&CサーバのIPアドレスと、仮想マシンと実機の違いに着目。',
        'a～dはア・ウ・エ・イ。内部モードへの切替えを急がず、転送時の隔離方針を守る。',
        'eは1。ARPテーブルと監査ログ上のMACアドレスを区別し、表の対応を公式解答例で確認。',
        'ログイン失敗が5回連続した利用者IDをロックする機能が要点。パスワードの解読に関する内容は添削対象外。',
        '同一MACアドレスのエントリが複数ある状態を確認。認証情報をデバッグログに出力しない。',
      ],
    },
    {
      title: 'インシデントレスポンスチーム', page: 15, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 26, written('1', '下線①', 30), written('2', '下線②', 30)),
        section(2, 26, ...[...'abcde'].map(key => short('1-' + key, '（1）' + key)),
          { id: '2', label: '（2）削除すべきファイルを全て選択', kind: 'multiple', options: [...'アイウエオカキ'] }),
        section(3, 26, written('rule', '検知ルール', 60)),
        section(4, 26, ...[...'fg'].map(key => ({ ...choice('1-' + key, '（1）' + key, logColumns), unordered: 'f・g' })),
          short('2-h', '（2）h'), choice('3-i', '（3）i', logColumns), choice('3-j', '（3）j', logColumns), short('4-k', '（4）k', 10),
          ...[...'lm'].map(key => ({ ...short('4-' + key, '（4）' + key, 10), unordered: 'l・m' }))),
        section(5, 27, written('rule', '新たな検知ルール', 60)),
        section(6, 27, written('n', 'n　通報窓口', 30), written('o', 'o　判定のタイミング', 50)),
      ],
      notes: [
        'メールフォルダ内のファイル読込みと、HTTPでのファイルのアップロードを別々のルールで検知。',
        'EDRのイベントを時系列に並べる。a～eは15:03、PC1、file1.v、file2.v、PC2。削除対象はア・ウ・エ・オ・キ。',
        'Vソフトのデータファイルの読込み後、1分以内に同一パスのファイルが上書きされること。',
        'f・gは添付ファイルの名称とサイズ、hはサイズ、iはアップロードされたファイルのサイズ、jはアクセス先URL。kはファイル圧縮、l・mはファイル名とファイルサイズ。',
        '装着されたUSBメモリのUSB-IDが情報システム課の管理対象に含まれないことを検知。',
        'nは社外向け通報窓口の設置。oは最初に判定し、影響の大きさや広がりに関する新事実が分かるたびに再判定。',
      ],
    },
  ],
  '2022-spring-pm1': [
    {
      title: 'Webアプリケーションプログラム開発のセキュリティ対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 6, choice('1', '（1）文字列の例', four), short('2', '（2）名称', 10), short('3-a', '（3）a', 5)),
        section(2, 7, written('1', '（1）下線③', 40), written('2', '（2）理由', 30), choice('3-b', '（3）b', four),
          short('4-c', '（4）c')),
        section(3, 7, written('d', 'd　図1の属性名を含める')),
      ],
      notes: [
        '（1）はア。HTTPとHTMLの改行を区別。（2）はプレースホルダ、aは改行コード。',
        '参加プロジェクトをセッションに基づいてサーバ側で特定する。bはPreparedStatementのウ、cはstmt。',
        '情報番号とプロジェクトIDの両方を条件に含め、プレースホルダで値を指定する。',
      ],
    },
    {
      title: 'セキュリティインシデント対応', page: 8, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 13, ...blanks('ab', six, 1), written('2', '（2）セキュリティ上の問題', 30), written('3', '（3）理由', 40)),
        section(2, 13, short('1-c', '（1）c', 15), short('2-d', '（2）d', 15), ...blanks('efg', [...'アイウ'], 3)),
        section(3, 13, written('1', '（1）理由', 35), written('2', '（2）対策', 50)),
        section(4, 13, short('h', 'h　英字', 10)),
      ],
      notes: [
        'aはア、bはエ。外部からLANへの通信許可設定の改変が問題。PCから操作できない領域にも被害があった。',
        'cはパストラバーサル、dはOSコマンドインジェクション。e～gはア・ウ・イ。正規化してから除外リストと比較。',
        'POSTのボディがログに残らなかった点と、sudoの設定で不要なオプションを許可しない対策を確認。',
        '検索結果への掲載を抑える指定。hはnoindex又はnone。',
      ],
    },
    {
      title: 'スマートフォン向けQRコード決済サービスの開発', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 18, ...blanks('ab', [...'アイ'])),
        section(2, 18, written('1-1', '（1）①', 30), written('1-2', '（1）②', 30), short('2-c', '（2）c', 5),
          ...blanks('de', [...'アイウ'], 3), short('4-f', '（4）f', 15), written('5-g', '（5）g', 40)),
        section(3, 18, written('1', '（1）場合', 20), written('2', '（2）機能', 30)),
      ],
      notes: [
        'aはイ（アカウント作成）、bはア（ログイン）。',
        '口座情報の漏えいと詐取のリスクに着目。cは写真、dはウ、eはイ。fは署名用電子証明書の有効性。gは乱数を書いた紙と顔や本人確認書類の同時撮影。',
        'スマートフォンの盗難に備え、Qアプリ起動時にPINコードで利用者を認証する。',
      ],
    },
  ],
  '2022-spring-pm2': [
    {
      title: 'Webサイトのセキュリティ', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 11, choice('1', '（1）構成要素', four), written('2', '（2）再発防止策', 35)),
        section(2, 11, ...[...'ab'].map(key => ({ ...short(key, key), unordered: 'a・b' }))),
        section(3, 11, ...blanks('cdefgh', [...'アイ'], 1), ...blanks('ij', four, 2)),
        section(4, 11, written('change', '下線③', 45)),
        section(5, 12, short('1-k', '（1）k', 15), written('2', '（2）対策', 25)),
        section(6, 12, short('1-1', '（1）脆弱性①', 15), short('1-2', '（1）脆弱性②', 15),
          written('2', '（2）時期', 20), written('3', '（3）見直し', 40), written('4', '（4）処理', 55)),
      ],
      notes: [
        'ライブラリの既知の脆弱性の有無を確認するか、信頼する入手先を明文化する。診断用のコードは添削対象外。',
        '利用者IDとセッションオブジェクト（順不同）。',
        'c～hはイ・ア・ア・ア・イ・イ。iとjはエとイ。クリックジャッキング対策のレスポンスヘッダを区別。',
        'サーバがアクセスする宛先を利用者の入力で変更できない設計に着目。リクエストの具体的な改変例は添削対象外。',
        'kはV氏が用意したサイト。returnURLは固定値にする。',
        'セッション管理と認可・アクセス制御の脆弱性。改良フェーズの休止期間の利用や、長いリリース期間の確保を検討。CSRF対策はトークン発行、埋込み、ひも付け、検証まで。',
      ],
    },
    {
      title: 'クラウドサービスへの移行', page: 13, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 24, short('1-a', '（1）a', 5), short('2-b', '（2）b　英字', 5), short('3-c', '（3）c　英字', 5),
          written('4', '（4）Webサイトの範囲', 60), written('5-d', '（5）d', 20)),
        section(2, 24, written('1', '（1）下線②', 30), written('2', '（2）下線③', 35)),
        section(3, 24, choice('1-e', '（1）e', [...'アイウエオ']), choice('2-f', '（2）f', [...'アイウ']),
          short('3-g', '（3）g', 5), short('4-h', '（4）h　数字'),
          ...[...'ij'].map(key => ({ ...short('4-' + key, '（4）' + key + '　数字'), unordered: 'i・j' }))),
        section(4, 25, ...blanks('klm', [...'アイウ'], 1), choice('2-n', '（2）n', four),
          ...blanks('op', [...'123456789', '10'], 3), { ...choice('4-q', '（4）q', four), page: 26 }),
        section(5, 26, ...blanks('rst', [...'アイウエオ'], 1), choice('2-u', '（2）u', [...'12345678']),
          choice('3-v', '（3）v', four), short('4-w', '（4）w', 10), short('4-x', '（4）x', 10)),
      ],
      notes: [
        'aはキャッシュ、bはDDoS、cはHost。遮断範囲は同じIPアドレスをもつサイト全体。dはTLSの接続先サーバ名。DNSと区別。',
        'STは認証サーバに送られない。ログイン失敗の監視で検知できる範囲を意識する。',
        'eはウ、fはア、gは偽造。hは1、i・jは3・4の順不同。',
        'k～nはウ・イ・ア・エ。OAuth 2.0の通信の対応はoが2、pが6。qはウ（PKCE）。',
        'r～tはオ・エ・ウ、uは8、vはイ。OpenID Connectの認証要求（w）とIDトークン（x）を区別。',
      ],
    },
  ],
} satisfies Archive
