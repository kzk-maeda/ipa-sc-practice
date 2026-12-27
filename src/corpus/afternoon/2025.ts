import { blanks, choice, section, short, written, type Archive } from './schema'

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

export default {
  '2025-autumn': [
    {
      title: 'コンサルティング業務で利用するSaaS', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, ...blanks('ab', ['できる', 'できない'])),
        section(2, 7,
          short('1', '（1）機能名'), short('2-c', '（2）c'), short('3-d', '（3）d'),
          ...[...'efg'].map(symbol => short('4-' + symbol, '（4）' + symbol)),
          written('5', '（5）工夫の内容')),
        section(3, 7, written('1-h', '（1）h'), short('2-i', '（2）i'), written('3', '（3）処理の内容')),
        section(4, 7, written('j', 'j　検査方法')),
      ],
      notes: [
        'a・bとも「できない」。CSPによるリソース読込み制御の効果を確認。',
        '対象はロール管理、cはタスク名。管理者、タスク期限の経過、権限変更の関係に着目。コードと回避方法の添削は対象外。',
        'ファイル形式と拡張子の整合を検査。対象機能はプロジェクト進捗管理。出力時にエスケープ。',
        'Sサービスの仕様に詳しい専門家による脆弱性検査。開発工程で行う検査を答える。',
      ],
    },
    {
      title: '暗号資産交換業におけるセキュリティ', page: 8, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 14, { id: 'symbols', label: '該当する記号を全て選択', kind: 'multiple', options: [...'アイウエオカ'] }),
        section(2, 14, written('method', '下線①')),
        section(3, 14,
          written('1-i', '（1）(i) と (ii) の間'), written('1-vi', '（1）(vi) と (vii) の間'),
          short('2-a', '（2）a'), written('3', '（3）対策')),
        section(4, 14, written('1', '（1）問題点'),
          ...blanks('bcde', four, 2), ...blanks('あい', [...'オカキク'], 2),
          written('3', '（3）根拠'), written('4', '（4）ファイルの内容')),
      ],
      notes: [
        '楕円曲線の署名方式はウ・エ。',
        'サイドチャネルによる署名鍵の漏えいリスクの識別に限定。',
        '移転情報の完全性に着目。共通鍵を使うaはメッセージ認証符号。複数担当者による相互確認を手順化。',
        '暗号化した署名鍵とパスワードの同時移送が危険。b～eはウ・ア・エ・ウ、あ・いはオ・ク。復号鍵Dの必要性と暗号鍵の出所を確認。',
      ],
    },
    {
      title: '情報システムのセキュリティ強化', page: 15, answerPage: 3, commentaryPage: 1,
      sections: [
        section(1, 24, short('1-a', '（1）a　英字', 10), short('2-b', '（2）b　英字', 5), short('2-c', '（2）c　英字', 5)),
        section(2, 24, ...blanks('de', ['ア', 'イ'])),
        section(3, 24, written('setting', '設定内容')),
        section(4, 24, written('1-f', '（1）f'), { ...written('2', '（2）追加する宛先'), page: 25 }),
        section(5, 25, written('1-g', '（1）g'), written('2', '（2）施策')),
      ],
      notes: [
        'aはDNSSEC（英字10字以内）、bはDoH、cはTLS（各英字5字以内）。',
        'dはイ、eはア。',
        'Kサービス設定サイトの許可接続元IPアドレスをa1.b1.c1.d1に限定。',
        'P社専用のKサービス用固定グローバルIPを各取引先に許可登録依頼。VPN接続前のHTTPS宛先はZ-IB、OS更新配布、認証基盤、Kサービス設定。',
        '認証方式1に個人スマホの電話番号を登録。接続ログでOSがXの社有PCを抽出しアカウントから利用者を特定、所属部の情報セキュリティ推進者に報告してYへの移行を依頼。',
      ],
    },
    {
      title: '製造業におけるセキュリティ管理', page: 26, answerPage: 4, commentaryPage: 2,
      sections: [
        section(1, 34, short('a', 'a', 5), short('b', 'b', 5)),
        section(2, 34, short('1-c', '（1）c'),
          ...['d', 'e'].map(symbol => ({ ...short('1-' + symbol, '（1）' + symbol), unordered: 'd・e' })),
          ...permissions),
        section(3, 34, written('f', 'f　対策と導入箇所'), written('g', 'g　対策と導入箇所')),
        section(4, 35, written('1-h', '（1）h　仕組み'), written('1-i', '（1）i　手順'),
          written('2-j', '（2）j　シナリオ'), written('2-k', '（2）k　仕組み'), written('2-l', '（2）l　手順')),
      ],
      notes: [
        'aは「未知の」、bは「暗号化」（各5字以内）。',
        'cは回避、d・eは移転と保有（順不同）。総務課は権限なし、情報システム課は権限変更のみ、営業部は読書き、製造部各課は読込みのみ。',
        '図3の（け）にFWを追加。社内LANから独立しUSBメモリの挙動を調べる検査用PC。認証強化だけでは不十分。',
        '早期復旧のため平常時に用意する仕組みと手順。例はSCADAのNCプログラムのバックアップ媒体・ソフトと復元手順、通信障害時に製造系だけのLANを作る機器と切離し手順。事例に沿う別解も考慮。',
      ],
    },
  ],
  '2025-spring': [
    {
      title: 'サプライチェーンのリスク対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 8, written('1', '（1）考え方'), written('2', '（2）明記すべき事項', 50)),
        section(2, 8, written('1', '（1）配置方法'), written('2', '（2）変更内容'),
          short('3-number', '（3）項番'), written('3-change', '（3）修正内容')),
        section(3, 8, ...four.map(symbol => short('1-' + symbol, '（1）' + symbol + '　項番')),
          ...[...'abc'].map(symbol => written('2-' + symbol, '（2）' + symbol))),
        section(4, 8, written('reason', '理由')),
        section(5, 9, short('1-d', '（1）d'), written('2-a', '（2）あ　利点', 40), written('2-i', '（2）い　利点', 40)),
      ],
      notes: [
        '企画・設計から対策を組み込む。再委託先にも委託先と同等の対策を求めさせる（2は50字以内）。',
        'PをQのサーバに事前配置して動作させる。変更はPの読込み箇所を削除。項番1に連携外部サービスの管理を追加。',
        'ア～エは10・4・5・11。aは開発環境の踏み台サーバの共用アカウント利用。b・cは問題なし。',
        'SBOMでソフトウェアとバージョンが分かり、脆弱性の影響有無を判断しやすい。定義だけでは不十分。',
        'dは踏み台サーバ。ツールFの利点は（あ）早期のエラー発見、（い）CI/CDの管理機能で自動実行（各40字以内）。',
      ],
    },
    {
      title: '脆弱性管理', page: 10, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 18, ...blanks('abcde', four)),
        section(2, 18, ...['f', 'g'].map(symbol => ({ ...written(symbol, symbol, 20), unordered: 'f・g' }))),
        section(3, 18, choice('1', '（1）h～k の組合せ', four), written('2', '（2）検知方法'), written('3', '（3）対策', 20)),
        section(4, 18, written('1-wa', '（1）WA-1 の根拠'), written('1-wb', '（1）WB-1 の根拠'), choice('2', '（2）項番', [...'123456'])),
        section(5, 19, written('1-current', '（1）現状値', 40), written('1-epss', '（1）EPSS 値', 40),
          written('2-l', '（2）l', 15), written('3', '（3）理由', 30)),
        section(6, 19, ...blanks('mnopqrst', [...'SABC'])),
      ],
      notes: [
        'サイト仕様に即しa～eはア・ア・ア・ア・イ。',
        '新たな脆弱性の発見とリスク再評価による値の変更（順不同、各20字以内）。',
        '（1）ウ。（2）OpenSSHの認証タイムアウト多発をログから検知し担当者にメール通知。（3）クライアント認証（20字以内）。',
        'ACは条件の複雑さ。WA-1とWB-1の前提条件の違いに着目し、機密性への影響と区別。（2）3。',
        '現状値は多くの公開情報の判断が必要、EPSSはFIRST公表値を利用（各40字以内）。lはEPSS値の監視（15字以内）。診断で悪用可能性を確認済み（30字以内）。',
        'm～tの優先度は順にA・A・C・A・B・B・A・S。',
      ],
    },
    {
      title: 'スマートフォン用アプリケーションプログラムの開発', page: 20, answerPage: 3, commentaryPage: 1,
      sections: [
        section(1, 27, written('1', '（1）下線①'), written('2', '（2）下線②'), written('3', '（3）下線③'),
          { ...written('4', '（4）下線④'), page: 28 }),
        section(2, 28, short('1', '（1）値'), ...blanks('abcdefgh', ten, 2), written('3', '（3）設定内容')),
        section(3, 28, choice('i', 'i', [...'あいうえお'])),
        section(4, 28, written('1', '（1）問題点', 20), written('2', '（2）機能')),
      ],
      notes: [
        '端末側の秘密情報とストレージのアクセス制御に着目。不正利用の具体的な方法やURL例は添削対象外。',
        '接続先ホスト名の確認。a～hはオ・ケ・ウ・コ・ア・イ・カ・キ。検証環境のプライベート認証局の信頼設定に着目。',
        'iは（い）。署名付きURLの生成と秘密情報の処理をサーバ側で完結。',
        '（1）利用者にURLの確認手段がない（20字以内）。（2）WebView呼出し前にHTTPSと正規の接続先を検証。',
      ],
    },
    {
      title: 'IT資産管理及び脆弱性管理', page: 29, answerPage: 4, commentaryPage: 2,
      sections: [
        section(1, 36, short('server', 'サーバ名'), written('change', '変更内容', 30)),
        section(2, 36, ...['a', 'b'].map(symbol => ({ ...written('1-' + symbol, '（1）' + symbol, 30), unordered: 'a・b' })),
          short('2-c', '（2）c　英字', 10), ...blanks('あいう', [...'XYZ'], 3), ...blanks('defgh', ten, 4)),
        section(3, 36, written('1', '（1）下線②', 40), written('2', '（2）下線③', 40),
          written('3-yes', '（3）する場合', 35), written('3-no', '（3）しない場合', 35)),
        section(4, 36, short('1', '（1）バージョン番号', 4), { ...choice('2', '（2）記号', four), page: 37 },
          { ...written('3', '（3）条件', 20), page: 37 }, { ...written('4-1', '（4）項番1', 60), page: 37 },
          { ...written('4-2', '（4）項番2', 40), page: 37 }),
      ],
      notes: [
        '権威DNSサーバで利用終了したサブドメインのCNAMEレコードを削除（変更内容30字以内）。',
        'a・bはレンタルサービスと他社データセンターの契約利用（順不同、各30字以内）。cはWHOIS（英字10字以内）。あ～うはZ・X・Y、d～hはオ・ア・イ・ク・キ。',
        '公開範囲と脆弱性有無の調査目的を区別（1・2は各40字以内）。継続なら一時停止・修正後に再開、終了なら切離し・廃棄（各35字以内）。',
        '出題時点で4.0（4字以内）、ウ、実際の悪用（20字以内）。情シ部が台帳上のSWの重要な脆弱性情報を継続確認（60字以内）、管理部門に対策優先度を通知し実施確認（40字以内）。',
      ],
    },
  ],
} satisfies Archive
