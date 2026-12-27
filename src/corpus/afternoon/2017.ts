import { section, written, short, choice, blanks, type Archive } from './schema'

const four = [...'アイウエ']
const five = [...'アイウエオ']
const six = [...'アイウエオカ']
const eight = [...'アイウエオカキク']

export default {
  '2017-autumn-pm1': [
    {
      title: 'ランサムウェアへの対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, choice('timestamp', 'タイムスタンプ情報', four)),
        section(2, 7, ...blanks('ab', six, 1), short('2', '（2）比較する時刻', 15),
          written('3-pc', '（3）営業用PCの設定', 35), written('3-x', '（3）ランサムウェアXの特徴', 35),
          { ...written('4', '（4）防げた被害', 25), page: 8 }),
        section(3, 8, ...blanks('cdefgh', ['可', '不可'], 1),
          written('2', '（2）下線④の理由', 30), written('3', '（3）可能性が低くなる理由', 35)),
        section(4, 8, written('damage', 'Gサーバの被害', 40)),
      ],
      notes: [
        'イ。ファイルの更新日時を時系列化する。',
        'aはオ、bはエ。感染開始とバックアップの終了時刻を比較する。共有フォルダをネットワークドライブに割り当てており、D・Gサーバも被害の対象になる。',
        'c～hは可・可・可・不可・可・不可。検体内の情報の限界と、電源断でメモリ上の一時情報が失われる点を確認する。',
        'バックアップも暗号化の被害を受けると共有フォルダの復元ができなくなる。',
      ],
    },
    {
      title: 'Webアプリケーション開発におけるセキュリティ対策', page: 9, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 13, short('1-a', '（1）ア　行番号'), short('1-i', '（1）イ　行番号'),
          short('1-order', '（1）必要なコードの記号を順に記入'), short('2', '（2）改修する行番号を全て記入'), choice('3', '（3）修正方法', five)),
        section(2, 14, ...blanks('ab', five, 1), written('2', '（2）適切な仕様', 40)),
        section(3, 14, written('1', '（1）改善した検査手順', 30),
          written('2', '（2）理由', 30), written('3', '（3）低減できるリスク', 50)),
      ],
      notes: [
        'アは9行目、イは11行目。バインド処理はカ・ア・イ・ウの順。21～23行目で出力時のエスケープ（ウ）を実施する。',
        'aはエ（Secure）、bはイ（HttpOnly）。認証後の転送先をWシステムのFQDNに限定する。',
        '本番環境での検査とブラウザの保護機能による検査結果への影響を確認。対応完了前に侵害されるリスクを低減する。',
      ],
    },
    {
      title: 'SSL/TLSを用いたサーバの設定と運用', page: 15, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 19, ...blanks('abcd', [...'アイウエオカキクケコサシス'], 1),
          written('2', '（2）役割', 40), choice('3', '（3）乱数列の性質', four)),
        section(2, 19, short('1-a', '（1）ア', 5), short('1-i', '（1）イ', 5),
          ...['①', '②'].map((label, i) => ({ ...written('2-' + (i + 1), '（2）公表情報' + label, 20), unordered: '①・②' })),
          short('3-e', '（3）e', 7)),
        section(3, 19, written('1', '（1）措置', 20),
          { id: '2', label: '（2）鍵交換方式を全て選択', kind: 'multiple', options: eight },
          { ...choice('3', '（3）リスク', four), page: 20 }, { ...written('4', '（4）指摘の理由', 40), page: 20 }),
      ],
      notes: [
        'a～dはコ・カ・オ・イ。偽サイトへの誤誘導リスクと、乱数列の予測不可能性（エ）を確認。',
        'アは利用、イは失効。影響を受けるWebサイトのFQDN、鍵が危たい化したとみられる日時を公表。eは鍵ペア。',
        'SSL 3.0を無効化する。PFSをもつ方式はウ・オ。鍵の管理と証明書の種類を確認。ドメイン認証だけでは運営組織を確認できない。',
      ],
    },
  ],
  '2017-autumn-pm2': [
    {
      title: 'IoTシステムのセキュリティ対策', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 14, short('1-a', '（1）a　検査項目名'),
          { id: '2-open', label: '（2）開いている場合を全て選択', kind: 'multiple', options: eight },
          { id: '2-closed', label: '（2）閉じている場合を全て選択', kind: 'multiple', options: eight },
          written('3-b', '（3）b　プロセスの動作', 30), written('4', '（4）出荷済み機器への対策', 60)),
        section(2, 14, ...blanks('cd', eight, 1), short('2-e', '（2）e　英字'), written('3', '（3）理由', 30)),
        section(3, 15, written('1', '（1）端末を制限する方法', 25),
          { id: '2-f', label: '（2）f　整理番号を全て選択', kind: 'multiple', options: ['A1', 'A2', 'B1', 'C1', 'C2', 'D1', 'D2'] },
          written('3', '（3）手法', 40), written('4', '（4）理由', 40), written('5', '（5）防げない場合', 50),
          written('6', '（6）追加認証の方法', 25), written('7', '（7）平常時と異なる状況', 40),
          written('8', '（8）契約条項', 25), written('9', '（9）構成管理上の問題点', 40),
          short('10-key', '（10）共通鍵を生成する構成要素'), short('10-encrypt', '（10）動画を暗号化する構成要素'),
          short('10-decrypt', '（10）動画を復号する構成要素'), written('10-share', '（10）共通鍵の共有方法', 25)),
      ],
      notes: [
        '通信の確認と、不要なデバッグ機能と起動設定を取り除いたファームウェアの配布に着目。検査の実行手順は添削対象外。',
        'cはカ、dはア、eはHTTPS。証明書パスの検証の有無を確認できる環境を用意する。',
        'クライアント証明書で端末を認証。fはA2・C2・D1・D2。利用者番号の追加確認と全利用者の認証失敗数の監視、受入時の検査合格、構成管理による迅速な影響判断が重要。Zアプリで鍵の生成と復号、Zカメラで暗号化し、Bluetoothで鍵を共有。認証への攻撃方法は添削対象外。',
      ],
    },
    {
      title: 'データ暗号化の設計', page: 16, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 28, short('1-a', '（1）a　英字4字', 4), short('1-b', '（1）b　英字8字', 8),
          short('2', '（2）PCの台数'), written('3', '（3）リスク', 60)),
        section(2, 28, short('1-c', '（1）c　英字4字', 4), written('2', '（2）仕様1の効果', 25),
          written('3-when', '（3）場合', 15), written('3-purpose', '（3）目的', 15), short('4', '（4）性質', 7),
          written('5-event', '（5）事象', 40), written('5-function', '（5）機能', 40)),
        section(3, 28, choice('1-step', '（1）エラーとなる手順', ['(ii)', '(iii)', '(iv)', '(v)', '(vi)', '(vii)', '(viii)']),
          written('1-command', '（1）API-Xのコマンド', 35), written('1-cause', '（1）エラーの原因', 35),
          { ...written('2', '（2）エラーとなる条件', 40), page: 29 }),
        section(4, 29, written('1', '（1）対策1の対象リスク', 45), written('2', '（2）対策2の対象リスク', 50)),
      ],
      notes: [
        'aはFISC、bはCRYPTREC。管理者やオペレータへの権限集中による契約情報流出に着目。暗号の解読に関する試算は添削対象外。',
        'cはFIPS。管理者単独でのマスタ鍵復元を防ぎ、機器交換時は部分鍵で復元する。耐タンパ性と異常検知時の保護機能に着目。',
        '手順(v)。DBαのデータ鍵をDBαのマスタ鍵IDで暗号化する際、鍵ストア2に該当マスタ鍵がない。複数クライアント間のデータ鍵ID重複にも注意。',
        '業務担当者・契約者によるアプリ経由の情報持出しと、管理者・オペレータが扱うメモリダンプ上の平文漏えいリスクを区別する。',
      ],
    },
  ],
  '2017-spring-pm1': [
    {
      title: '社内で発生したセキュリティインシデント', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 7, ...blanks('abc', [...'アイウエオカキ'], 1), choice('2-d', '（2）d　項番', [...'12345']),
          choice('3-from', '（3）送信元', [...'アイウエオカキクケ']), choice('3-to', '（3）宛先', [...'アイウエオカキクケ']),
          choice('3-service', '（3）サービス', [...'アイウエオカキクケ'])),
        section(2, 7, short('name', '攻撃名', 10), short('device', '機器名')),
        section(3, 7, written('1', '（1）防ぐことができる理由', 35),
          short('2-syn', '（2）SYNの経路を順に記入'), short('2-syn-ack', '（2）SYN-ACKの経路を順に記入')),
      ],
      notes: [
        'a～cはカ・オ・エ、dは5。送信元はケ、宛先はカ、サービスはキ。通信の対応関係を確認する。',
        '中間者攻撃。CRMサーバの真正性を検証する。',
        '管理用PCとサーバ間の通信がPCセグメントを通らない。SYNはC→A、SYN-ACKはA→Bの経路。',
      ],
    },
    {
      title: 'Webサイトのセキュリティ対策', page: 8, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 13, written('reported', 'L氏に確認した内容から分かる値', 25), written('log', 'ログイン記録から分かる値', 25)),
        section(2, 13, short('1-a', '（1）a　カタカナ', 20), choice('2-b', '（2）b　項番', [...'12345']),
          short('3-c', '（3）c', 10), short('3-d', '（3）d', 10), short('4-e', '（4）e', 10), short('4-f', '（4）f', 10)),
        section(3, 13, { id: '1', label: '（1）属性を全て選択', kind: 'multiple', options: eight },
          short('2-g', '（2）g　攻撃名', 15), written('3-h', '（3）h　仕様', 25)),
      ],
      notes: [
        '本人が申告した当日のログイン回数と、同じ利用者IDで記録された当日のログイン回数を照合する。',
        'aはクロスサイトリクエストフォージェリ、bは3。cは現在のパスワード、dは知り得ない。eはconfirm、fはsubmit。',
        'カ・キ。gはセッションハイジャック。hは許可したタグで使える属性の制限。',
      ],
    },
    {
      title: 'クラウドサービスの認証連携', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 18, written('condition', 'ログイン記録の抽出条件', 35)),
        section(2, 18, ...blanks('abcd', four, 1), ...blanks('ef', [...'1234'], 2), choice('3-g', '（3）g', five),
          short('4-h', '（4）h', 5), short('4-i', '（4）i', 5), written('5', '（5）認証連携が成立する理由', 35)),
        section(3, 18, choice('travel-number', '交通費精算サービス　番号', [...'123456789', '10']),
          written('travel-reason', '交通費精算サービス　理由', 35),
          choice('group-number', 'グループウェアサービス　番号', [...'123456789', '10']),
          written('group-reason', 'グループウェアサービス　理由', 35)),
      ],
      notes: [
        '接続元IPがF社のグローバルIPに該当しない記録を抽出する。',
        'a～dはウ・エ・ア・イ、e・fは処理1・4、gはウ、hはIdP、iは改ざん。この構成ではブラウザが認証情報を中継する。',
        '交通費精算は（3）でFWが社外からIdPへの通信を遮断。グループウェアは（1）でクラウド側の接続元IP制限に該当する。',
      ],
    },
  ],
  '2017-spring-pm2': [
    {
      title: 'マルウェアの解析', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 14, { id: '1', label: '（1）該当する情報を全て選択', kind: 'multiple', options: five },
          short('2-a', '（2）a'), short('2-b', '（2）b')),
        section(2, 14, short('1', '（1）コモンネーム', 15), short('2', '（2）サーバ名'),
          { ...written('3', '（3）設定内容', 45), page: 15 }),
        section(3, 15, written('1', '（1）方法', 40), written('2', '（2）理由', 60)),
        section(4, 15, written('1-c', '（1）c', 20), written('2-d', '（2）d　措置', 30), short('3-e', '（3）e', 10)),
        section(5, 15, written('1', '（1）相違点', 30), short('2-f', '（2）f　機器名'), written('3', '（3）感染の可能性がある場合', 55)),
        section(6, 15, written('1', '（1）作業', 20), written('2', '（2）対応', 25), written('3-g', '（3）g', 40)),
      ],
      notes: [
        '揮発性情報はウ・エ。aはプロキシサーバ、bはDHCPサーバ。',
        '証明書の対象となるFQDNと、管理された解析環境の各構成要素の役割に着目。',
        '定義ファイルに基づく検知の限界を確認。解析や検知を回避する手法は添削対象外。',
        'cはプロキシサーバの遮断リスト。dは脆弱性Kの修正プログラム適用、eはパスワード変更。',
        'PDF閲覧ソフトの修正プログラム適用状況をパッチ配信サーバで確認。適用前のQ社サイト閲覧を調べる。',
        '被疑PCのHDDを複製する時期を見直し、解析中は代替PCを貸与する。gは自動起動に関する設定内容。',
      ],
    },
    {
      title: '社内システムの情報セキュリティ対策強化', page: 16, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 26, short('1-a', '（1）a　英字'), ...blanks('bd', four, 2), short('3-c', '（3）c')),
        section(2, 26, short('1-e', '（1）e'), written('1-f', '（1）f　抽出条件', 30),
          short('2-g', '（2）g'), written('2-h', '（2）h　抽出条件', 25),
          written('3-external', '（3）外部DNSサーバの設定変更', 35), written('3-internal', '（3）内部DNSサーバの設定変更', 35),
          written('4-i', '（4）i　抽出条件', 30)),
        section(3, 26, written('1', '（1）注意点', 20), written('2', '（2）求める機能', 40)),
        section(4, 26, short('j', 'j')),
        section(5, 27, written('measure', 'セキュリティ強化案', 35)),
      ],
      notes: [
        'aはSMTP over TLS。bはウ、dはア。cは内部メールサーバ。',
        'プロキシログでマルウェアに関連するURL、外部メールサーバで社外への転送を抽出。外部DNSは内部DNSからの問合せ、内部DNSは社外名の問合せを拒否。iは社内専用ドメイン以外のFQDN。',
        '対象ファイルを暗号化しないこと。サーバとPCの検出結果をシステム部運用グループへ通知する機能。',
        'jはPC-LAN。',
        '業務LAN内の全サーバにホスト型IPSを導入する。検知に加え通信の遮断が必要。',
      ],
    },
  ],
} satisfies Archive
