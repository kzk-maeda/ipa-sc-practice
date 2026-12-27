import { blanks, choice, section, short, written, type Archive } from './schema'

const four = [...'アイウエ']
const five = [...'アイウエオ']
const six = [...'アイウエオカ']
const seven = [...'アイウエオカキ']
const eight = [...'アイウエオカキク']
const locations = [...'あいうえおか']

export default {
  '2019-autumn-pm1': [
    {
      title: '電子メールのセキュリティ対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, short('a', 'a')),
        section(2, 7, ...blanks('bcdefghi', ['○', '×'], 1), short('2-j', '（2）j'),
          written('3', '（3）SPF認証が失敗する理由', 50), written('4', '（4）確認できる事項', 20)),
        section(3, 7, short('k', 'k'), short('l', 'l'), short('m', 'm'), short('n', 'n')),
        section(4, 7, written('method', '送信ドメイン認証の限界', 50)),
      ],
      notes: [
        'aはMAIL FROM。SPFで確認される送信者アドレスに着目。',
        'b～iのうち○はgだけ。jはx1.y1.z1.1。送信側DNSの登録値とSMTP接続元IPの不一致、本文とヘッダの改ざんの有無を確認。',
        'kはmail.x-sha.co.jp.、lはx2.y2.z2.1、mはquarantine、nはr。',
        '送信ドメイン認証が成功しても、取引先の正しいドメインかは別途確認が必要。なりすましの方法は添削対象外。',
      ],
    },
    {
      title: 'セキュリティインシデント対応におけるサイバーセキュリティ情報の活用',
      page: 8, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 12, written('1', '（1）遮断された理由', 20), choice('2-a', '（2）a　機器', [...'abcdefg']),
          ...['1', '2'].map(n => ({ ...written('3-' + n, '（3）痕跡' + n, 30), unordered: '痕跡1・2' })),
          { id: '4', label: '（4）共有すべき情報を二つ選択', kind: 'multiple', options: seven, page: 13 }),
        section(2, 13, choice('1', '（1）証明書', four), choice('2', '（2）下線⑤', six),
          short('3-no', '（3）項番'), short('3-source', '（3）送信元'), short('3-destination', '（3）宛先'),
          short('3-service', '（3）サービス'), short('3-action', '（3）動作'),
          short('4-b', '（4）b', 10), short('4-c', '（4）c', 10), short('4-d', '（4）d', 10),
          written('5-e', '（5）e　特徴', 30)),
      ],
      notes: [
        'プロキシ認証失敗。aは（b）。IPアドレスMへのHTTP通信とサービスLへのDNS通信の成功ログを確認する。共有する情報はイ・ウ。',
        '証明書はエ。ルール3でDMZからインターネットへのDNS通信を許可。bは権威DNSサーバ、cは外部DNSサーバ、dは再帰的クエリ。特定ドメインへの大量の問合せに注意。',
      ],
    },
    {
      title: '標的型攻撃への対応', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 19, written('1', '（1）目的', 25),
          ...['1', '2'].map(n => ({ ...written('2-' + n, '（2）活動' + n, 20), unordered: '活動1・2' }))),
        section(2, 19, ...blanks('abcd', six)),
        section(3, 19, written('1-e', '（1）e', 25), written('2', '（2）検知できない状態', 40),
          written('3', '（3）Rログでの検知方法', 30)),
      ],
      notes: [
        'メモリ上の証拠を保全する。感染拡大と外部への情報送信を防ぐために隔離する。',
        'a～dはウ・イ・オ・ア。ログで確認できる事実に対応付ける。',
        'eはw1.x1.y1.z1との通信履歴。通信前の隔離では通信履歴に現れない。RログからマルウェアMのハッシュ値を検索する。',
      ],
    },
  ],
  '2019-autumn-pm2': [
    {
      title: 'ソフトウェア開発におけるセキュリティ対策', page: 3, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, written('1', '（1）下線①', 75), choice('2-alpha', '（2）α', eight),
          choice('2-beta', '（2）β', eight), choice('2-gamma', '（2）γ', eight), written('3', '（3）結論の根拠', 100)),
        section(2, 12,
          ...[...'1234'].map(n => ({ id: '1-' + n, label: '（1）対策' + n + 'の対象を全て選択',
            kind: 'multiple' as const, options: five })),
          short('2-a', '（2）あ'), short('2-i', '（2）い'), short('2-u', '（2）う'),
          short('3-a', '（3）a　コマンド名'), short('3-b', '（3）b　コマンド名'),
          choice('4-e', '（4）え', seven), choice('4-o', '（4）お', seven), choice('4-ka', '（4）か', seven)),
        section(3, 12, { id: '1', label: '（1）該当する用語を全て選択', kind: 'multiple', options: six },
          written('2', '（2）必要な措置', 60), { ...choice('3-ki', '（3）き', five), page: 13 },
          { ...choice('3-ku', '（3）く', five), page: 13 }, { ...short('4-ke', '（4）け', 5), page: 13 },
          { ...short('4-ko', '（4）こ', 5), page: 13 }),
        section(4, 13, ...blanks('cdefgh', [...'アイウエオカキクケコ'])),
      ],
      notes: [
        '再感染リスクと、外部送信機能の調査結果、遠隔操作やSSH接続の記録を照合。隠蔽方法は添削対象外。',
        '対策1・2はイ、3はア・エ、4はウ・エ・オ。通信制御とファイルの完全性確認を区別。え・お・かはオ・カ・キ。具体的なコマンドは添削対象外。',
        'ア・ウ。実行環境のバージョンを把握し最新の情報を管理する。きはア、くはウ、けはレビュー、こは第三者。',
        'c～hはオ・ア・エ・カ・キ・ウ。コンテナとアプリ、実行環境を区別する。',
      ],
    },
    {
      title: '工場のセキュリティ', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 24, written('1', '（1）判定が難しいケース', 50), choice('2-a', '（2）a', five),
          choice('3-b', '（3）b', five), short('4-c', '（4）c', 10)),
        section(2, 24, ...blanks('def', [...'アイウエオカキクケ'], 1),
          ...[...'123'].map(n => ({ ...choice('2-' + n, '（2）活動' + n + 'のステップ', [...'1234567']), page: 25 }))),
        section(3, 25, short('g', 'g', 10), short('h', 'h', 10)),
        section(4, 25, written('1', '（1）セキュリティ上の効果', 25), ...blanks('ijk', [...'アイウ'], 2),
          written('3', '（3）接続前の措置', 30)),
        section(5, 25, choice('1-office', '（1）事務LAN用', locations), choice('1-sensor', '（1）センサNET用', locations),
          { ...written('2', '（2）優れている点と理由', 60), page: 26 }),
        section(6, 26, choice('1', '（1）下線④の値', five),
          ...['1', '2'].map(n => ({ ...written('2-' + n, '（2）措置' + n, 25), unordered: '措置1・2' }))),
        section(7, 26, choice('1-4-lan', '（1）図4 工場LAN', five), choice('1-4-pc', '（1）図4 標準PC', five),
          choice('1-4-fa', '（1）図4 FA端末', five), choice('1-5-lan', '（1）図5 事務LAN', five),
          choice('1-5-net', '（1）図5 F-NET', five), choice('1-5-sensor', '（1）図5 センサNET', five),
          choice('1-5-pc', '（1）図5 標準PC', five), choice('1-5-fa', '（1）図5 FA端末', five),
          ...['1', '2'].map(n => ({ ...written('2-' + n, '（2）追加事項' + n, 20), unordered: '追加事項1・2' }))),
      ],
      notes: [
        '社内ブラウザと同じUser-Agentの場合は識別が難しい。aはエ、bはア、cはサイトU。',
        'd～fはカ・キ・オ。活動1～3はステップ1・7・3。各段階と対策の対応を確認する。',
        '無線の機密性とMACアドレスだけで認証する場合の限界に着目。',
        '一方向の転送でFA端末への外部からの指示を防ぐ。i～kはイ・ウ・ア。USBメモリは接続前にスキャンする。',
        '事務LAN用は（い）、センサNET用は（か）。両方ともF-NETから分離されるのでFA端末が保護される。',
        'イのCVSS環境値。パッチ適用と対象ソフトウェアの利用停止が例。',
        '図4はエ・エ・ア、図5はエ・ア・ア・エ・ア。管理・維持のための措置とリスクアセスメント結果を追加する。',
      ],
    },
  ],
  '2019-spring-pm1': [
    {
      title: 'Webサイトのセキュリティ', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, short('1-a', '（1）a'),
          ...blanks('bcd', eight, 2).map(field => ({ ...field, unordered: 'b・c・d' })),
          written('3', '（3）操作の内容', 20)),
        section(2, 7, choice('e', 'e', ['ⅲ', 'ⅳ', 'ⅴ', 'ⅵ'])),
        section(3, 7, short('1-f', '（1）f　URL'), written('2-g', '（2）g', 30),
          short('3-h', '（3）h', 20), short('3-i', '（3）i', 20), short('3-j', '（3）j', 5)),
      ],
      notes: [
        'aはSame-Origin。b～dはイ・キ・クの順不同。WebサイトBへのログインに着目。',
        'eは（ⅴ）。同一オリジンの制約が働く箇所を確認する。',
        'fはWebサイトA、gは売れ筋商品情報配信の申込ページのオリジン。Originヘッダの値を許可リストと照合し、一致を確認する。',
      ],
    },
    {
      title: 'クラウドサービスのセキュリティ', page: 9, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 15, written('1', '（1）アクセスポイントの設定', 30), short('2-a', '（2）a'),
          short('2-b', '（2）b'), written('3', '（3）エラーが表示されなかった理由', 20)),
        section(2, 15, written('1', '（1）下線③', 35), ...blanks('cdef', four, 2),
          written('3', '（3）下線④の理由', 40)),
      ],
      notes: [
        '無線LAN接続先とメールサービスPの正当性を区別する。HTTPから接続を開始した時点での証明書検証の有無に着目。偽装の手順は添削対象外。',
        'c～fはウ・ア・エ・イ。認証サーバXがオリジンbとsの一致を確認する点が重要。不正アクセスの手順は添削対象外。',
      ],
    },
    {
      title: 'IoT機器の開発', page: 16, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 21, choice('method', '下線①の方式', six)),
        section(2, 21, short('1', '（1）追加する情報', 15), written('2', '（2）ゲームサーバの仕様', 30),
          written('3-spec', '（3）認証トークンの仕様', 20), written('3-scope', '（3）利用できる範囲', 35),
          ...blanks('abc', six, 4), written('5', '（5）下線⑤', 25), short('6', '（6）性質の名称', 10)),
        section(3, 21, written('protection', 'ハッシュ値リストを保護する方法', 25)),
      ],
      notes: [
        'エのHMAC。メッセージ認証の目的に合う方式を選ぶ。',
        'トークンにゲームプログラムIDを含め、鍵を共有する範囲と利用可能な範囲を対応付ける。a～cはオ・エ・カ。（6）は耐タンパ性。不正利用の具体策は添削対象外。',
        'ハッシュ値リストをTPMに保存する。',
      ],
    },
  ],
  '2019-spring-pm2': [
    {
      title: 'マルウェア感染と対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, short('a', 'a　機器名'), short('b', 'b　機器名')),
        section(2, 12, written('target', '調査する内容', 20), written('method', '調査の手段', 25)),
        section(3, 12, written('1', '（1）下線②の理由', 30), written('2', '（2）下線③の方法', 55)),
        section(4, 12, written('1', '（1）TCP/IPパケットの特徴', 40),
          short('2-c', '（2）c', 15), short('2-d', '（2）d', 15), short('2-e', '（2）e', 15)),
        section(5, 12, short('1-f', '（1）f', 10), ...blanks('gh', six, 2),
          ...['1', '2'].map(n => ({ ...written('3-' + n, '（3）方法' + n, 35), unordered: '方法1・2' }))),
        section(6, 12, written('1-i', '（1）i', 20), written('2-j', '（2）j', 40), written('3-k', '（3）k', 65)),
      ],
      notes: [
        'aはFW1、bはプロキシサーバ。',
        '削除済みファイルの調査に備えて、空きセクタの情報も保全する。',
        'MACアドレスだけに依存する端末識別の限界を確認。アクセス制御の回避方法は添削対象外。',
        '暗号モードに関する用語は公式資料で確認。暗号の解析は添削対象外。',
        'fは読み取る、gはカ、hはオ。情報漏えいを防ぐ通信管理の観点に限り、持出しの手順は添削対象外。',
        'iは信頼するCAの証明書。クライアント証明書の提示が必要な場合と、FW1の製造元が安全性を確認していないCAによるサーバ証明書の場合を区別する。',
      ],
    },
    {
      title: '情報セキュリティ対策の強化', page: 13, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 24, short('a', 'a', 5), short('b', 'b', 5), short('c', 'c', 5)),
        section(2, 24, short('1-d', '（1）d', 10), short('2', '（2）ネットワークアドレス')),
        section(3, 24, short('1-e', '（1）e　IPアドレス'), short('2-f', '（2）f　プロトコル名（英字）', 5),
          choice('3-g', '（3）g', five), short('4-h', '（4）h　英字', 10)),
        section(4, 24, choice('i', 'i', four)),
        section(5, 25, written('1', '（1）不十分な理由', 55), written('2', '（2）判断の根拠', 50),
          written('3', '（3）一時的な対処', 15), written('4', '（4）フルスキャンの目的', 40),
          written('5', '（5）下線⑤の理由', 50)),
        section(6, 25, written('1', '（1）設定変更の内容', 50), written('2', '（2）見直し後の運用方法', 40)),
        section(7, 25, short('j', 'j', 10)),
      ],
      notes: [
        '営業秘密の要件。aは秘密管理、bは有用、cは非公知。',
        'dはオープンリレー。許可するネットワークはx1.y1.z1.16/29。',
        'eはx1.y1.z1.18、fはNTP、gはア、hはCRYPTREC。',
        'iはエ。ファイルの同一性をハッシュ値で確認する。',
        'ログの利用者IDと実際の操作者を区別し、アクセス時の担当者の所在を確認。パスワードを変更する。圧縮ファイルの有無を調べるフルスキャンと展開時のリアルタイムスキャンを区別。',
        '接続元を設計部LANと製造部LANだけに制限する。初期パスワードには利用者ごとに異なるランダムな文字列を使う。',
        'jは管理者に通知。集中管理により検知を管理者が把握できるようにする。',
      ],
    },
  ],
} satisfies Archive
