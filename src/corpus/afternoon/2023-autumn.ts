import { choice, section, short, written, type Archive } from './schema'

const four = [...'アイウエ']
const impact = [...'大中小']
const rating = [...'ABCD']

export default {
  '2023-autumn': [
    {
      title: 'Webアプリケーションプログラムの開発', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 6, choice('1', '（1）XSSの種類', [...'アイウ']), written('2', '（2）対策', 30)),
        section(2, 6, written('method', '図3', 50)),
        section(3, 6, written('1', '（1）処理の内容', 60), written('2', '（2）情報の取得', 50), written('3', '（3）影響', 40)),
        section(4, 6, written('browser', 'ブラウザの仕組み', 40)),
      ],
      notes: [
        'イ。格納型XSSへの対策として、レビュータイトルの出力時にエスケープする。',
        '文字数制限だけでは出力時の安全性を保証できない。具体的な回避方法は対象外。',
        '図4の処理が会員のセッションと個人情報に与える影響を区別する。情報の取得手順は添削対象外。',
        'Cookieの送信先がドメインによって制限される仕組みを説明する。',
      ],
    },
    {
      title: 'セキュリティ対策の見直し', page: 7, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 14,
          ...['a', 'b'].map(s => ({ ...short('1-' + s, '（1）' + s), unordered: 'a・b' })),
          ...['c', 'd'].map(s => ({ ...written('2-' + s, '（2）' + s, 40), unordered: 'c・d' })),
          written('3', '（3）ブラウザの動き', 60)),
        section(2, 14, written('1', '（1）下線②', 40), short('2-e', '（2）e')),
        section(3, 14, short('1', '（1）プロトコル'), short('2-f', '（2）f'), written('3-g', '（3）g', 20),
          written('4', '（4）理由', 40), written('5', '（5）変更内容', 70), { ...short('6-h', '（6）h'), page: 15 },
          { id: '7-3', label: '（7）表3の項番', kind: 'multiple', options: [...'1234'], page: 15 },
          { id: '7-4', label: '（7）表4の項番', kind: 'multiple', options: [...'1234567'], page: 15 }),
      ],
      notes: [
        'a・bは利用者IDとパスワード。c・dは認証局の信頼性とサーバ名の不一致。HTTPSに切り替えた後にサーバ証明書を受け取る。',
        '外部共有先に私用アドレスを指定できる点を確認。eはMACアドレス。',
        'RADIUS、fは秘密鍵、gは業務PCから取り出せないこと。EAP-TLSの認証情報の保存先を限定し、来客用の送信元IPを分離。hはDNS。表3の1、表4の1と4を削除。',
      ],
    },
    {
      title: '継続的インテグレーションサービスのセキュリティ', page: 16, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 21, { id: 'symbols', label: '該当する記号を全て選択', kind: 'multiple', options: [...'アイウエオ'] }),
        section(2, 22, written('1', '（1）下線②', 50), choice('2', '（2）技術', four), choice('3', '（3）手法名', four),
          written('4', '（4）下線⑤', 35), written('5', '（5）WebAuthnの仕組み', 40), choice('6-a', '（6）a', [...'アイウエオカ'])),
        section(3, 22, written('1', '（1）下線⑦', 40), written('2', '（2）対応', 20), written('3', '（3）利点', 20),
          written('4-impact', '（4）影響', 20), written('4-action', '（4）対応', 20)),
      ],
      notes: [
        'ウ、エ。コンテナの分離範囲と外部通信の可否を区別。',
        'TOTPの有効期間と秘密情報の保護に着目。（2）ア、（3）イ。WebAuthnはオリジンと署名をサーバが確認。aはア。',
        '偽アプリ配布のリスクとWebサイトからの削除、HSMによる秘密鍵の保護。起動できなくなる影響にはアップデートで対応。',
      ],
    },
    {
      title: 'リスクアセスメント', page: 23, answerPage: 2, commentaryPage: 2,
      sections: [
        section(1, 31, short('a', 'ア　該当する項番全て／なし'), choice('i', 'イ', impact),
          choice('u', 'ウ', rating), written('e', 'エ')),
        section(2, 31, written('1-a', '（1）あ'), written('2-i', '（2）い'), short('2-u', '（2）う　該当する項番全て／なし'),
          choice('2-e', '（2）え', impact), choice('2-o', '（2）お', [...'高中低']), choice('2-ka', '（2）か', rating),
          written('2-ki', '（2）き')),
        section(3, 31, short('a', 'a　該当する項番全て／なし'), short('b', 'b　該当する項番全て／なし')),
      ],
      notes: [
        'アは10、11、12、13。イは大、ウはC。エはSサービスへのログイン元をW社プロキシだけに限定。',
        'リスクの状況、該当する管理策、被害の大きさ、発生頻度、総合評価と追加対策の一貫性を確認。公式例は2～3ページにあり、例に限定しない。',
        'aは5、10、12。bは2、3、4。',
      ],
    },
  ],
} satisfies Archive
