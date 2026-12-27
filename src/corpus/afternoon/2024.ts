import { blanks, choice, section, short, written, type Archive } from './schema'

const five = [...'アイウエオ']

export default {
  '2024-autumn': [
    {
      title: 'インシデントレスポンス', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 11,
          short('1-a', '（1）a　ホスト名'), short('2-b', '（2）b　ホスト名'), short('3-c', '（3）c　アカウント名'),
          short('4-d', '（4）d　対策', 10), written('5', '（5）下線①'), written('6', '（6）下線②'), written('7', '（7）下線③'),
          ...['1', '2'].map(n => ({ ...written('8-' + n, '（8）検出の仕組み ' + n), unordered: '二つの仕組み' }))),
        section(2, 11, written('e', 'e'), written('f', 'f')),
      ],
      notes: [
        'aはPC-C、bはfilesv、cはドメイン名を含むuser019、dは無効化。管理者拒否リスト、通信先とタスクの調査に着目。検出には対策サービスの停止ログとドメインサーバの反復接続のログをそれぞれ示す。',
        'eは仮想PCへのRDP接続元のIP制限。fはDLPによるファイル持出しの制限。',
      ],
    },
    {
      title: 'ドメイン名変更', page: 12, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 20, short('1-a', '（1）a'), short('2-b', '（2）b')),
        section(2, 20, short('c', 'c　英字', 10)),
        section(3, 20, choice('1', '（1）FQDN', five), choice('2-d', '（2）d', five)),
        section(4, 20, written('1', '（1）下線②'), written('2-mail', '（2）メールの内容'),
          written('2-risk', '（2）想定される被害'), choice('3-e', '（3）e', five)),
        section(5, 21, written('1', '（1）見直しの内容'), written('2-spf', '（2）SPFの失敗理由'),
          written('2-dkim', '（2）DKIMの失敗理由')),
      ],
      notes: [
        'aはA社ドメイン名、bは全て。',
        'cはSMTPS。メール自体の暗号化と通信経路の暗号化を区別。',
        '（1）はエ。DKIMのセレクタとドメインを確認。（2）dはイ。',
        '旧ドメインの再利用に伴う偽の修正プログラムや、社外サービスのパスワード再設定メールの誤送信による乗っ取りリスク。eはア。',
        'SPFにTサービスの送信元IPを追加。Yサービスの送信元が未登録である点と、DKIM署名対象のSubjectが変更される点を区別する。',
      ],
    },
    {
      title: 'クレジットカード情報の漏えい', page: 22, answerPage: 3, commentaryPage: 1,
      guidance: '設問2（1）の画面図は、各項目の配置を上から順に文章で記入し、公式解答例の図と照合してください。',
      sections: [
        section(1, 29, ...[...'abcde'].map(symbol => short(symbol, symbol))),
        section(2, 29, written('1', '（1）画面全体の配置'), short('2-name', '（2）パラメータ名'),
          short('2-value', '（2）値'), written('3', '（3）処理内容')),
        section(3, 29, written('1', '（1）下線③'), written('2-f', '（2）f')),
      ],
      notes: [
        'aは5、bはクロスサイトスクリプティング、cは格納、dは2、eはSQLインジェクション。',
        '公式の図と照合。書換え前の選択肢を残さず、配送先、支払情報欄、画面下のボタンを確認。パラメータ名と値を区別し、情報漏えいのタイミングを確認する。',
        'アクセスログに含まれる機微情報の保護に着目。fは配送先・支払方法選択画面にアクセスしたアカウント名。',
      ],
    },
    {
      title: 'セキュリティ診断', page: 30, answerPage: 4, commentaryPage: 2,
      sections: [
        section(1, 39, choice('1-a', '（1）a', [...'アイウエオカキクケコサシスセソタチツテトナ']),
          short('2-b', '（2）b　URL'), written('3-c', '（3）c　操作'), written('4-d', '（4）d　修正方法'),
          written('5-e', '（5）e　効果'), written('5-f', '（5）f　効果')),
        section(2, 39, written('g', 'g'), written('h', 'h')),
        section(3, 39, written('i', 'i　改善方針'), written('j', 'j　理由'),
          written('k', 'k　改善方針'), written('l', 'l　理由')),
      ],
      notes: [
        'aはイ、bは表1のテスト環境、cはメール受信者によるログイン。使用済みセッションIDの無効化と再発行、HTTPSの強制、MIMEタイプの強制を区別。',
        '登録情報の変更に伴う本人確認とAPIキーの管理が防御の観点。具体的な攻撃手順は添削対象外。',
        'WebAPIの改善とWebアプリの改善を別々に、被害軽減の理由と対にする。例はAPI接続元の制限、多要素認証。合理的な別解も考慮。',
      ],
    },
  ],
  '2024-spring': [
    {
      title: 'APIセキュリティ', page: 3, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, short('a', 'a')),
        section(2, 12, short('1-b', '（1）b　整数'), written('2-data', '（2）検証対象のデータ', 20),
          written('2-content', '（2）検証の内容', 20), written('3', '（3）追加する処理', 40),
          short('4-c', '（4）c'), written('5-d', '（5）d', 30)),
        section(3, 12, written('1', '（1）実装する仕組み', 35), short('2-e', '（2）e'), short('2-f', '（2）f'),
          short('3', '（3）ルール1のパターン'), written('4-benefit', '（4）利点', 25), written('4-action', '（4）実施内容', 25)),
      ],
      notes: [
        'aはステートレス。',
        'bは500。JWTヘッダのalgがNONEではないこと、利用者IDとmidの一致を検証。cは共通モジュールP、dは連続失敗時のアカウントロック。',
        'テストサーバのアクセスを記録し確認。e・fはHeader。パターンは大文字と小文字を考慮。検知設定は誤遮断を防ぐが、アラートの精査が必要。',
      ],
    },
    {
      title: 'サイバー攻撃への対策', page: 13, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 21, written('1-a', '（1）a'), written('2', '（2）弊害', 25), ...blanks('bc', ['DNS-F', 'DNS-K'], 3)),
        section(2, 21, written('1-d', '（1）d'), written('1-e', '（1）e'), written('2', '（2）注意喚起の内容')),
        section(3, 21, written('1', '（1）下線③', 30), written('2', '（2）理由', 40)),
        section(4, 21, written('1', '（1）外部サービス', 20), written('2', '（2）軽減できる理由', 40)),
      ],
      notes: [
        '公開Webサーバと取引先向けWebサーバの可用性、正常通信の誤検知に着目。bはDNS-K、cはDNS-F。',
        '認証情報は正規のVPNダイアログだけに入力し、メールから開いた画面には入力しない。具体的な攻撃手順は対象外。',
        '再送への耐性を比較。SPAパケットが一意で、再利用時に破棄される点に着目。',
        '上流でのDDoS防御が可能なCDNやISPのサービスなど。UTM設定の変更によって取引専用PC以外からの通信が到達しない点を確認。',
      ],
    },
    {
      title: 'Webセキュリティ', page: 22, answerPage: 3, commentaryPage: 1,
      sections: [
        section(1, 30, short('1', '（1）項番'), written('2', '（2）下線②')),
        section(2, 30, written('1', '（1）下線③'), ...blanks('abcd', ['○', '×'], 2)),
        section(3, 30, written('1', '（1）下線④', 30), written('2', '（2）追加する処理', 60)),
        section(4, 30, written('1', '（1）理由', 35), written('2', '（2）下線⑦'), written('3', '（3）下線⑧'),
          written('4', '（4）追加する処理', 35)),
      ],
      notes: [
        '（1）は項番9。問合せ管理機能の出力先と管理者権限への影響に着目。',
        'CSRF対策ではトークンとセッションの対応を確認。a～dは×、×、○、×。',
        '注文番号だけに依存せず、ログイン中の利用者と注文の所有者が一致する場合のみ許可。',
        '変更先にPOSTデータを送れない点と、サイトP以外を拒否する送信先検証を確認。認証情報の取得手順は添削対象外。',
      ],
    },
    {
      title: 'Webアプリケーションプログラム', page: 31, answerPage: 4, commentaryPage: 1,
      guidance: '問題PDFの2ページ目に正誤表があります。表1のNo.16のパーミッションは775です。設問2（3）のシステム運用担当者の欄は、IPAが設問不成立としたため解答不要です。',
      sections: [
        section(1, 39, choice('1-a', '（1）a', five), short('2-b', '（2）b　所属グループ'), short('3-c', '（3）c　番号')),
        section(2, 39, short('1-d', '（1）d　行番号'), short('2-e', '（2）e'),
          written('3-info', '（3）システム開発者・情報'), choice('3-location', '（3）システム開発者・出力場所', five),
          short('4-f', '（4）f'), written('5-g', '（5）g'), { ...short('6-h', '（6）h'), page: 40 },
          { ...choice('7', '（7）修正後のソースコード', five), page: 40 }),
      ],
      notes: [
        'aはア、bはpersonal、cは4。',
        'dは5、eは例外。運用担当者は設問不成立で評価対象外。開発者はパスワード、氏名、住所、電話番号、メールアドレスと出力場所オ。fはSHA-256など、gは例外の再送出、hはfinally。（7）はア。',
      ],
    },
  ],
} satisfies Archive
