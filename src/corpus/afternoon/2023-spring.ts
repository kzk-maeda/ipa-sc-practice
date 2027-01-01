import { blanks, choice, section, short, written, type Archive } from './schema'

const modes = ['バインド', 'コネクト']
const four = [...'アイウエ']

export default {
  // 午後Ⅰは正誤表のページを含むので、冊子のノンブルよりPDFのページが1大きい。
  '2023-spring-pm1': [
    {
      title: 'Webアプリケーションプログラム開発', page: 3, answerPage: 1, commentaryPage: 1,
      guidance: '設問2（1）で変数名を選ぶ参照先は図5から図4に訂正されています。問題PDFの2ページ目に正誤表があります。',
      sections: [
        section(1, 7, short('1-a', '（1）a　行番号'), short('2-b', '（2）b　変数名'),
          short('3-c', '（3）c'), short('3-d', '（3）d')),
        section(2, 7, short('1-e', '（1）e　変数名'), short('2-f', '（2）f　英字', 10),
          short('3', '（3）不具合の名称', 15), short('4-g', '（4）g'), short('4-h', '（4）h'),
          short('4-i', '（4）i'), short('5-j', '（5）j　属性名')),
      ],
      notes: [
        'aは13、bはin。注文番号をプレースホルダにしてPreparedStatementで処理する。',
        'eはorderNo、fはstatic。レースコンディションを避け、注文番号を引数で渡して個別のインスタンスを使う。jは得意先コード。',
      ],
    },
    {
      title: 'セキュリティインシデント', page: 8, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, short('a', 'a')),
        section(2, 12, short('1-b', '（1）b', 10),
          choice('2-c', '（2）c', modes), written('2-reason', '（2）下線①の理由（表1～3の項番を含む）', 40),
          choice('3-d', '（3）d', modes), written('3-reason', '（3）下線②の理由（表1～3の項番を含む）', 40),
          short('4-e', '（4）e　表2の数')),
        section(3, 12, written('1', '（1）下線③の理由', 30), written('2', '（2）下線④の理由', 30),
          short('3-f', '（3）f　サーバ名', 10)),
      ],
      notes: [
        'aはパッシブ。FTPでのデータ転送時の接続方向を区別する。',
        'bはコミュニティ。表1～3のログを突き合わせ、①は1-3・2-3・3-3と拒否、②は1-4・2-4・3-4と許可を関連付ける。eは1365。',
        'DNSのレコードの仕様を区別する。取得時点で内容が変わり得るので、実際に稼働した受付サーバのファイルを調査する。',
      ],
    },
    {
      title: 'クラウドサービス利用', page: 13, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 18, ...blanks('abc', [...'アイウ'], 1), written('2', '（2）利用できない理由', 40)),
        section(2, 18, ...blanks('def', [...'アイウ'], 1), choice('2-g', '（2）g', [...'アイウエオ'])),
        section(3, 18, written('1', '（1）アクセス方法の違い', 30), written('2', '（2）追加する設定', 40),
          choice('3', '（3）方式', ['ア', 'イ']), short('4-h', '（4）h'), short('4-i', '（4）i'),
          short('5-a', '（5）あ'), short('5-j', '（5）j'), short('5-k', '（5）k'), short('5-l', '（5）l'),
          short('5-i', '（5）い'), short('5-m', '（5）m'), short('5-n', '（5）n'), short('5-o', '（5）o')),
      ],
      notes: [
        'a～cはア・イ・ウ。本社のUTMからのアクセスに限定する送信元制限機能に着目。',
        'd～gはア・ウ・イ・イ。サービスのサーバ証明書、認証局の証明書、信頼されたルート証明書を区別。',
        'プロキシからPサービス経由に変更し、Lサービスでは営業所のUTMのグローバルIPを許可。方式はイ、hは6、iは2。あは4でSaaS-aのURLを研究開発部に許可、いは3で外部ストレージを全員に禁止。',
      ],
    },
  ],
  '2023-spring-pm2': [
    {
      title: 'Webセキュリティ', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 11, written('method', '下線①の別の方法', 30)),
        section(2, 11, ...blanks('ab', [...'アイウエオ'], 1), short('2-c', '（2）c　機能番号'),
          written('3', '（3）設定内容（画面名を含む）', 60), written('4', '（4）初期値の条件', 40)),
        section(3, 11, { id: '1', label: '（1）該当する画面を全て選択', kind: 'multiple', options: four },
          choice('2-first', '（2）① 画面遷移', [...'ABCDE']), written('2-first-reason', '（2）① 理由', 40),
          choice('2-second', '（2）② 画面遷移', [...'ABCDE']), written('2-second-reason', '（2）② 理由', 40)),
        section(4, 11, written('1-d', '（1）d', 30), written('2', '（2）下線⑥', 40)),
        section(5, 11, written('1', '（1）下線⑦', 30), short('2-e', '（2）e　パラメータ名', 15),
          short('2-f', '（2）f　パラメータ名', 15)),
        section(6, 12, written('1', '（1）診断開始までの時間に関する対策', 40),
          written('2', '（2）問合せ件数を減らす対策', 50)),
      ],
      notes: [
        '診断対象サイトの設計書を確認する。',
        '診断範囲と画面遷移の対応、検索結果が1件以上となるテスト条件を確認する。診断の具体的手順や入力値は添削対象外。',
        '対象画面はウ・エ。Aは連続5回の誤入力によるロック、Cは1会員1回の申込み制限。遷移と理由の対応を確認する。',
        'スクリプトからのCookieへのアクセス制限と、入力情報を保護する必要性を区別。攻撃の手口は添削対象外。',
        'セッションと利用者の所属に基づくアクセス制御に着目。回避方法は添削対象外。',
        '各社で資産管理システムにWebサイトの情報を登録する。問合せ窓口をA社の診断部門に集約し知見をグループで共有する。',
      ],
    },
    {
      title: 'Webサイトのクラウドサービスへの移行と機能拡張', page: 13, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 23, ...blanks('abcdefghi', ['○', '×'])),
        section(2, 23, ...blanks('jkl', four, 1), written('2', '（2）イベント検知のルール（JSON形式）')),
        section(3, 23, ...blanks('mno', ['新日記サービス', 'サービスT'], 1),
          short('2-p', '（2）p　番号'), short('2-q', '（2）q　番号'),
          { id: '3', label: '（3）該当する記号を全て選択', kind: 'multiple', options: four, page: 24 }),
        section(4, 24, written('1', '（1）理由（パラメータ名を含む）', 40),
          written('2', '（2）検証方法', 70)),
        section(5, 24, written('1', '（1）下線⑤', 40), written('2', '（2）権限管理の変更内容', 50),
          written('3', '（3）見直し後の設定', 40)),
      ],
      notes: [
        'a～iは○・×・×・○・○・×・○・○・○。',
        'j～lはウ・エ・イ。システム4000のアカウント1110～1199を対象に、オブジェクトストレージのオブジェクト削除を検知する。',
        'mは新日記サービス、n・oはサービスT。pは3、qは7。要求と応答を区別する。当時のリストではウ・エ。',
        'codeパラメータの保護に着目。検証コードのSHA-256ハッシュ値をbase64urlエンコードした値とチャレンジコードを比較する。',
        '変更履歴を含む機密情報の管理に注意。承認権限を開発リーダーだけに限定し、Xトークンはダウンロードだけを許可する。',
      ],
    },
  ],
} satisfies Archive
