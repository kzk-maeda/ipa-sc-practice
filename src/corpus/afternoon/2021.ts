import { section, written, short, choice, blanks, type Archive } from './schema'

const four = [...'アイウエ']

export default {
  // 公式PDFの2ページ目に正誤表があるため、印刷されたページ番号に1を加える。
  '2021-autumn-pm1': [
    {
      title: 'セキュリティインシデント', page: 3, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 8, written('1-a', '（1）a', 20), written('2', '（2）目的（「操作ログ」を使用）', 25),
          short('3-b', '（3）b'), short('3-c', '（3）c')),
        section(2, 8, short('1', '（1）項番'), short('2-start', '（2）開始日時'), short('2-end', '（2）終了日時')),
        section(3, 8, written('1', '（1）目的', 30), short('2-d', '（2）d', 10), short('3-e', '（3）e', 5),
          written('4-f', '（4）f', 20)),
      ],
      notes: [
        'SSHのフィンガプリントで接続先が保守用中継サーバかを確認。操作ログの改ざんや削除を防ぐ。bは保守PC-A、cはインターネット。',
        '表1の項番6。該当期間は6月14日7時0分から同日9時30分まで。',
        'パスフレーズで秘密鍵の不正利用を防ぐ。dはパスワード認証、eは秘密鍵、fは送信元IPアドレスの固定。',
      ],
    },
    {
      title: 'システム開発での情報漏えい対策', page: 9, answerPage: 1, commentaryPage: 1,
      guidance: '冊子12ページの図2に訂正があります。問題PDFの2ページ目の正誤表を確認してください。',
      sections: [
        section(1, 14, short('a', 'a', 15), short('b', 'b', 10)),
        section(2, 14, { id: '1-accounts', label: '（1）アカウントを全て選択', kind: 'multiple', options: [...'アイウ'] },
          written('1-action', '（1）操作', 35), choice('2', '（2）処理', ['(i)', '(ii)', '(iii)', '(iv)', '(v)', '(vi)']),
          short('3-c', '（3）c　整数'), short('3-d', '（3）d　整数'), short('4-e', '（4）e'), short('5-f', '（5）f', 10)),
        section(3, 14, written('behavior', '下線③', 45)),
      ],
      notes: [
        'aはPパスワードの変更、bはPCにコピー。',
        'ア・イで離任者のアカウントをグループから削除。（2）は(ii)、fは多要素認証。暗号解読やパスワード推測に関する内容は添削対象外。',
        'ファイルを開いて内容を表示する時点の情報漏えいリスクに着目。端末でのマルウェア対策も必要。',
      ],
    },
    {
      title: 'PCのマルウェア対策', page: 15, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 20, written('1', '（1）初動対応', 15), short('2', '（2）情報', 10), written('3-a', '（3）a', 35),
          written('3-b', '（3）b', 20), written('3-c', '（3）c', 25), written('4', '（4）追加調査の範囲', 25)),
        section(2, 20, short('1-no1', '（1）① 項番'), short('1-from1', '（1）① 送信元'),
          short('1-no2', '（1）② 項番'), short('1-from2', '（1）② 送信元'), short('2-d', '（2）d'), short('2-e', '（2）e')),
        section(3, 20, written('1', '（1）下線⑤', 30), written('2', '（2）下線⑥', 35)),
      ],
      notes: [
        'LANから切り離し、ディスクイメージを確保。最新の定義ファイルを保存したDVD-Rを使用し、定義を更新して対策ソフトの画面を操作。社内全PCとサーバからのアクセスを調査。',
        '項番3の送信元は総務部LANと営業部LAN、4は技術部LAN。dはV社配布サイトのURL、eは全て。',
        'バージョンアップ時には登録の変更が必要。実行ファイルの照合だけではマクロの安全性は保証されない。',
      ],
    },
  ],
  '2021-autumn-pm2': [
    {
      title: '協力会社とのファイルの受渡し', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, short('1-a', '（1）a　4字', 4), short('1-b', '（1）b　4字', 4), choice('2-c', '（2）c', four)),
        section(2, 12, written('1', '（1）改修方法', 45), written('2', '（2）許可されるファイル', 40),
          written('3-script', '（3）制限されるスクリプト', 30),
          { ...written('3-call', '（3）変更後の呼出し方法', 50), page: 13 }),
        section(3, 13, ...blanks('de', four, 1), written('2', '（2）措置', 40)),
        section(4, 13, written('1-f', '（1）f', 20), written('2', '（2）ほかの場合', 40)),
        section(5, 13, written('1-g', '（1）g', 20), ...[...'hijk'].map(key => short('2-' + key, '（2）' + key, 10)),
          written('3', '（3）理由', 50)),
      ],
      notes: [
        'a・bはそれぞれ不等号の小なりと大なりを表すHTML文字参照。診断用のコードは添削対象外。',
        '出力するURLはHTTP又はHTTPSに限定。CSPで同一オリジンの外部ファイルを許可し、HTML内のスクリプトは別ファイルに移す。',
        'dはウ、eはア。アップロード前にU社が管理する鍵でファイルを暗号化。',
        '同一利用者IDでのログイン失敗を確認。アクセス元IPアドレスだけで判定する場合の限界を考える。',
        'gはKサービスとのメッセージの中継。hは生体認証、iはKサービス、jはアカウント削除、kは無効化。ファイル受渡し用PCだけにアクセスを限定可能。',
      ],
    },
    {
      title: 'マルウェア感染への対処', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 24, ...blanks('abcd', [...'アイウ'], 1), short('2-e', '（2）e　英字8字', 8)),
        section(2, 24, choice('1', '（1）構成を示す用語', four), { ...written('2', '（2）原因', 35), page: 25 }),
        section(3, 25, written('1', '（1）設定変更', 40), written('2', '（2）通信拒否が必要な理由', 40),
          written('3-f', '（3）f', 20), written('4', '（4）挙動', 25), written('5', '（5）理由', 45)),
        section(4, 25, short('1-g', '（1）g　日付'), written('2-h', '（2）h', 25),
          written('3', '（3）通信記録の内容', 30), written('4', '（4）対応', 30)),
      ],
      notes: [
        'a～dはア・イ・イ・ウ。eはCRYPTREC。',
        'エ（ローカルブレイクアウト）。Bサービスのアクセス制限による通信拒否が原因。',
        'DNSの対策とUTMによる通信制御を併用。fはイベントログ消去を示すログ。確認ツールの検知範囲と、UTMのIDSによる検知・管理者への連絡に着目。',
        'gは7月14日、hはIPリスト登録済みのIPアドレス。連携端末以外のIPアドレスからの通信がある会員を優先。連携端末の一時隔離の効果も考慮。',
      ],
    },
  ],
  '2021-spring-pm1': [
    {
      title: '認証システムの開発', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 5, written('1', '（1）利点', 30), written('2', '（2）欠点', 30), ...blanks('abc', [...'アイウ'], 3),
          choice('4-alpha', '（4）α', [...'あいうえおかきくけこ'])),
        section(2, 6, ...blanks('de', [...'アイウエオ'], 1), short('2-upload', '（2）アップロード', 6),
          short('2-download', '（2）ダウンロード', 6), choice('3-beta', '（3）β', [...'あいうえおかきくけこ']),
          choice('3-gamma', '（3）γ', [...'あいうえおかきくけこ'])),
        section(3, 6, choice('1', '（1）必要最小限の権限', four), written('2', '（2）該当する会員', 35)),
        section(4, 6, written('method', '利用者認証の実現方法', 50)),
      ],
      notes: [
        'S側の多要素認証の実装が不要になるが、Tの障害時にSも利用できない。a～cはア・イ・ウ、αはえ。',
        'dはウ、eはア。ファイル送受信はいずれも攻撃者のアカウント。βはい、γはか。',
        '必要最小限の権限はエ。S認証モジュールに利用者IDとパスワードを登録していないS会員が対象。',
        'Tで認証されたS会員のT-IDを、Sの登録情報と照合する。',
      ],
    },
    {
      title: 'ネットワークのセキュリティ対策', page: 7, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 11, written('1', '（1）影響', 30), short('2', '（2）攻撃の名称', 20), ...blanks('ab', [...'アイウエオカ'], 3),
          { ...short('4-c', '（4）c', 6), page: 12 }, { ...short('5-d', '（5）d', 15), page: 12 },
          { ...short('6-e', '（6）e　英字', 10), page: 12 },
          ...blanks('fg', [...'アイウエオカ'], 7).map(slot => ({ ...slot, page: 12, unordered: 'f・g' }))),
        section(2, 12, written('1', '（1）リスク', 30), ...blanks('hi', [...'アイウエオカキクケ'], 2),
          ...blanks('jklm', ['許可', '拒否'], 3),
          { ...choice('4-n', '（4）n', [...'アイウエオカ']), unordered: 'n・p' },
          choice('4-o', '（4）o', [...'アイウエオカ']),
          { ...choice('4-p', '（4）p', [...'アイウエオカ']), unordered: 'n・p' }),
      ],
      notes: [
        '公開Webサーバの名前解決が不能。DNSリフレクション攻撃。a・bはア・イ、cはA、dはランダム化、eはDNSSEC。f・gはオ・カ（順不同）。',
        '権威DNSサーバのサービス停止リスクを低減。h・iはカ・ク、ゾーン転送はkだけ許可、j・l・mは拒否。n・pはオ・カ（順不同）、oはア。',
      ],
    },
    {
      title: 'セキュリティ運用', page: 13, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 17, written('a', 'a', 20)),
        section(2, 17, choice('switch', 'L2SW', ['L2SW1', 'L2SW2', 'L2SW3', 'L2SW4'])),
        section(3, 17, choice('1-b', '（1）b', four), choice('2-c', '（2）c', [...'アイウエオ']),
          written('3', '（3）設定変更の内容', 30)),
        section(4, 17, short('1-2', '（1）活動（2）に必要な情報', 10), short('1-4', '（1）活動（4）に必要な情報', 10),
          written('2', '（2）方法', 55)),
      ],
      notes: [
        '修正プログラムの展開前にPCの動作に問題がないことを確認。',
        '図1のL2SW1。',
        'bはエ、cはイ。WoLの起動パケットを他のセグメントへ転送するよう変更。',
        '活動（2）はIPアドレス、（4）はMACアドレス。EDRのエージェントが夜間のarpコマンド実行を検知したら、当該PCを隔離する。',
      ],
    },
  ],
  '2021-spring-pm2': [
    {
      title: 'インシデント対応体制の整備', page: 2, answerPage: 1, commentaryPage: 1,
      sections: [
        section(1, 12, written('1', '（1）下線①', 45), written('2', '（2）安全な設定方法', 35),
          written('3', '（3）判定する手法', 45), short('4-a', '（4）a', 8), short('5-b', '（5）b　数値')),
        section(2, 12, written('route', '下線④', 50)),
        section(3, 12, choice('1-c', '（1）c', [...'アイウエオカキ']),
          ...blanks('de', [...'アイウエオカキ'], 2).map(slot => ({ ...slot, unordered: 'd・e' })),
          choice('2-f', '（2）f', [...'アイウエオカキ'])),
        section(4, 12, short('1', '（1）個数'), written('2', '（2）理由', 70),
          { ...written('3', '（3）設定変更の内容', 45), page: 13 }, { ...short('4', '（4）個数'), page: 13 },
          { ...written('5', '（5）措置', 75), page: 13 }),
        section(5, 13, written('review', '評価に加えるべき観点', 30)),
      ],
      notes: [
        'パスワードの使い回しを避ける。普段と異なるログインはIPから得た地理情報やCookieによる端末識別で判定。aはタイムゾーン、bは9。',
        'USBメモリなどの可搬媒体と管理用PCを含め、ネットワーク分離だけでは防げないリスクを確認。',
        'cはオ、d・eはイ・カ（順不同）、fはウ。対応体制とライフサイクルを確認。',
        '（1）は5、（4）は24。一般利用者と管理者の権限差、接続元制限に着目。FW2は外部からの通信をN社とV社に限定する。',
        '複数の脆弱性が同時に悪用される可能性、又は対応を見送った脆弱性の影響を考慮する。',
      ],
    },
    {
      title: 'クラウドセキュリティ', page: 14, answerPage: 2, commentaryPage: 1,
      sections: [
        section(1, 22, choice('1', '（1）名称', [...'アイウエオカ']), written('2', '（2）利用状況と問題', 60),
          written('3-active', '（3）稼働させたまま行う方法', 55), written('3-stopped', '（3）停止させて行う方法', 55)),
        section(2, 22, written('target', '調査すべきもの', 40)),
        section(3, 22, short('1-a', '（1）a'), short('1-b', '（1）b'), { ...choice('2-c', '（2）c', four), page: 23 }),
        section(4, 23, written('1', '（1）支障が出る業務', 25), choice('2', '（2）番号', [...'1234']),
          choice('3', '（3）番号', [...'1234']), choice('4-stage', '（4）段階', [...'アイウエオ']),
          written('4-method', '（4）判定の方法', 30)),
        section(5, 23, short('1', '（1）規格又は認証の例', 20), choice('2-d', '（2）d', [...'1234'])),
        section(6, 23, written('1', '（1）要件2', 30), written('2', '（2）要件4及び5', 40)),
      ],
      notes: [
        'オ。多数の私物機器の接続でIPアドレスが枯渇。稼働時はL2SWのミラーポートでDHCP OFFERの数を調べ、停止時はIPアドレスが配布されないことを確認。',
        '最大の被害を想定し、企画部員がアクセスできるチャットエリアの共有情報を調査。',
        'aはC-PC、bはAP、cはエ。IEEE 802.1X認証とアドレス割当ての順序を確認。',
        'インターネットでの情報収集や顧客への提案・企画立案など。要件4は2、要件5は1。ウの段階でTLSクライアント認証により機器を判定。',
        '規格・認証の例はISAE3402/SSAE16、ISMS認証。dは4。',
        '秘密鍵の書出しを禁止し、管理者がPソフトの設定を一般利用者権限で変更できないようにする。',
      ],
    },
  ],
} satisfies Archive
