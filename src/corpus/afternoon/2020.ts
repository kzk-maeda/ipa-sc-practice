import { blanks, choice, section, short, written, type Archive } from './schema'

const six = [...'アイウエオカ']
const servers = ['SP', 'IdP']

export default {
  '2020-october-pm1': [
    {
      title: 'スマートフォンを用いた決済', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, written('1-method', '（1）手段', 30), written('1-issue', '（1）問題', 25),
          written('2-a', '（2）a', 30)),
        section(2, 7, choice('1-item', '（1）変更する設定項目', [...'あいうえ']),
          written('1-setting', '（1）変更後の設定内容', 25),
          choice('2-b', '（2）b', six), short('2-c', '（2）c', 5), choice('2-d', '（2）d', six)),
        section(3, 7, written('1', '（1）Nシステムの挙動', 40),
          choice('2-item', '（2）修正すべき処理', ['1', '2-a', '2-b']),
          written('2-change', '（2）修正後の処理', 25)),
      ],
      notes: [
        '会員番号だけで本人確認する問題と有効期限の不足に着目。aはHMAC値α・βの一致の検証。なりすまし手順は添削対象外。',
        'DNS設定の保護とサーバ証明書の検証を区別する。bはオ、cはFQDN、dはイ。',
        '登録の有無を応答から判別できないよう、2-bの表示を2-aと同じにする。',
      ],
    },
    {
      title: '電子メールのセキュリティ対策', page: 8, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 13, short('1-a', '（1）a　プロトコル名（英字）', 5),
          short('2-b', '（2）b　プロトコル名（英字）', 5)),
        section(2, 13, written('1', '（1）下線①の理由', 35), short('2-c', '（2）c', 10),
          written('3', '（3）復号できなくなる場合', 25)),
        section(3, 13, short('d', 'd', 10), short('e', 'e', 5), short('f', 'f', 10), short('g', 'g', 5)),
      ],
      notes: [
        'aはLDAP、bは証明書の失効状態を確認するOCSP。',
        '通信経路を暗号化してもメールサーバ上のメールは平文。cはメールサーバ。秘密鍵を誤って削除すると復号できない。',
        'dはディジタル署名、eは検証、fはMLの登録メンバ、gはML。',
      ],
    },
    {
      title: 'Webシステムのセキュリティ診断', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 19, written('1', '（1）下線①の理由', 35), written('2', '（2）設定変更の内容', 30),
          choice('3-a', '（3）a　接続点', [...'abcdef'])),
        section(2, 19, short('1-b', '（1）b', 15), short('2-item', '（2）変更する項目'),
          written('2-change', '（2）変更する内容', 20), short('3-equipment', '（3）機器'),
          written('3-setting', '（3）変更後の設定', 55),
          short('4-c', '（4）c'), short('4-d', '（4）d'), choice('4-e', '（4）e', ['許可', '拒否'])),
      ],
      notes: [
        'ネットワーク型IPSの役割と診断範囲の整合に着目。具体的な診断方法や制御の変更手順は添削対象外。',
        '専用の利用者IDを用意し、業務影響を避けるため日時を0～8時に調整。対象機器と管理用端末を区別する。制御の回避手順は添削対象外。',
      ],
    },
  ],
  '2020-october-pm2': [
    {
      title: '百貨店におけるWebサイトの統合', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, short('a', 'a'), short('b', 'b')),
        section(2, 12, written('prohibition', '事業承継時の禁止事項', 70)),
        section(3, 12, ...blanks('cdfg', [...'アイウエオカキクケコサ'], 1),
          ...blanks('eh', [...'アイウエオカキク'], 2), written('3-i', '（3）i　処理内容', 50)),
        section(4, 12, written('1-j', '（1）j', 40), { ...written('2-k', '（2）k', 40), page: 13 },
          ...['1', '2'].map(n => ({ ...written('3-' + n, '（3）被害' + n, 30), page: 13, unordered: '被害1・2' }))),
        section(5, 13, choice('1-i', '（1）い　時点', [...'1234']), choice('1-u', '（1）う　時点', [...'1234']),
          choice('2-a', '（2）あ', servers), choice('2-i', '（2）い', servers), choice('2-u', '（2）う', servers),
          choice('3-e', '（3）え', servers), choice('3-ka', '（3）か', servers),
          choice('3-ki', '（3）き', servers), choice('3-ku', '（3）く', servers)),
      ],
      notes: [
        'aはLDAP-P・LDAP-Q・LDAP-R、bはLDAP。サイトPの運用に必要な通信も含める。',
        '本人の同意なく、承継前の利用目的を達成するのに必要な範囲を超えて個人情報を扱えない。',
        'c・d・f・gはウ・ア・ケ・イ、e・hはウ・キ。例外を投げる前に認証確認済みの状態を解除する。',
        'パスワードの誤送信を防ぎ、再設定用URLを登録済みアドレスだけに送る。Pでのポイント不正利用とQでの不正購入に着目。',
        'い・うは2・4。図7のあ・い・うはSP・IdP・SP、図8のえ・か・き・くはSP・IdP・IdP・SP。',
      ],
    },
    {
      title: 'クラウドサービスを活用したテレワーク環境', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 23, choice('1', '（1）OTPの生成に使用する情報', six), written('2', '（2）OTPの問題', 30),
          ...blanks('abcdef', six, 3)),
        section(2, 23, written('method', '下線③', 30)),
        section(3, 23, written('1', '（1）下線④', 35),
          { id: '2', label: '（2）許可するアクセス先を全て選択', kind: 'multiple', options: six, page: 24 }),
        section(4, 24, written('method', '下線⑥の方法', 35)),
        section(5, 24, written('control', '下線⑦の対策', 35)),
        section(6, 24, written('1-g', '（1）g', 20), written('2', '（2）起こり得る問題', 25),
          written('3', '（3）必要な仕組み', 30)),
      ],
      notes: [
        '（1）イ。第三者によるOTP生成を防ぐ。a～fはウ・エ・イ・ア・カ・オ。認可コードとトークンの検証時点を区別。',
        '端末の画面を外部から撮影されるリスクを考慮する。',
        '画面キャプチャによる情報漏えいのリスク。ノートPCからのアクセスはア・ウ・エに限定する。',
        'セキュリティ対策に関する第三者の監査報告書で確認する。',
        'DaaS-Vでクライアント証明書を使ってデバイスを認証する。',
        'パスワードや利用者が設定したPINの推測リスクに着目。VPNでもクライアント証明書によるデバイス認証を行う。',
      ],
    },
  ],
} satisfies Archive
