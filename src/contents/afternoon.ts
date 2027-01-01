import type { Collection } from './types'

export const afternoon: Collection = {
  slug: 'afternoon',
  title: '午後Ⅰの頻出論点',
  description: '情報処理安全確保支援士の旧午後Ⅰ（2017年春期〜2023年春期、12回・36問）の出題趣旨、解答例、採点講評から、複数回で問われた論点を選びました。各テーマから該当の大問を開けます。',
  lessons: [
    {
      kind: 'article', slug: 'segmentation', name: 'ネットワーク分離とFWの通過条件', group: 'ネットワーク',
      summary: '構成図に通信の向きを書き込み、分離した二つのLANの間で何を許すかを考えます。',
      examples: [
        { paper: '2018-spring-pm1', number: 3, section: 2, focus: 'ファイル転送とFWの位置' },
        { paper: '2017-spring-pm1', number: 1, section: 3, focus: '管理用通信の経路' },
      ],
      sections: [
        { heading: '通信を開始する側からたどる', text: '研究用PCから転送サーバへファイルを取りに行く場合、接続元は研究用PCです。データが戻る向きだけを見て、サーバ起点の新規接続まで許可しないようにします。' },
        { heading: '制御点を通るか確認する', text: '同じセグメント内で直接通信する2台なら、別のセグメントとの境界に置いたファイアウォール（FW）は通りません。分離後の図では、通信経路上のどの機器が不要な接続を止めるかを探します。' },
        { heading: '許可条件を答案にする', text: '例えば「研究用PCから転送サーバへのHTTPS接続だけを境界FWで許可する」と書きます。戻り通信の扱いは、通信状態を追跡する装置かどうかと、問題文のルール適用順で判断します。' },
      ],
      takeaway: '送信元、宛先、サービス、制御する機器を一組にして書きます。',
      quiz: { question: 'PCからの取得だけが必要で、応答は接続状態に基づき許可されます。新規接続の許可は？', options: ['PCから転送サーバへ', '転送サーバからPCへ'], answer: 0, why: '取得を開始するのはPCです。ファイル本体の流れる方向とは逆になります。' },
    },
    {
      kind: 'article', slug: 'dns', name: 'DNSの役割と名前解決の経路', group: 'ネットワーク',
      summary: '公開サイトの名前を答える役割と、社内端末の代わりに名前を調べる役割を図で区別します。',
      examples: [
        { paper: '2021-spring-pm1', number: 2, section: 1, focus: '公開サイトの名前解決と障害の影響' },
        { paper: '2019-autumn-pm1', number: 2, section: 2, focus: 'DNS通信の許可先と監視' },
        { paper: '2018-spring-pm1', number: 2, section: 2, focus: '外部ドメインの名前解決' },
      ],
      exchange: {
        participants: ['社内端末', 'キャッシュDNS', '権威DNS'],
        messages: [
          { route: 'LM', label: '名前を問い合わせる', text: '端末は設定されたリゾルバに問い合わせます。有効なキャッシュがあれば、その場で回答できます。' },
          { route: 'MR', label: '担当するサーバに照会', text: 'キャッシュに答えがない場合です。ここでは上位から委任をたどる過程を省き、対象ゾーンの権威DNSへ問い合わせる部分を示します。' },
          { route: 'RM', label: 'レコードとTTLを返す', text: '権威DNSが管理する名前のレコードを返します。TTLはその情報をキャッシュに保持できる時間の目安です。' },
          { route: 'ML', label: '照会結果を回答', text: '端末は回答のアドレスを使い、Webサーバなどへ別の通信を開始します。' },
        ],
      },
      sections: [
        { heading: '障害が及ぶ範囲', text: '公開ゾーンの権威DNSが全て停止すると、外部の利用者は有効なキャッシュが切れた後に新しい回答を得られなくなります。Webサーバ自体は動いていても、名前でアクセスできないことがあります。' },
        { heading: '誰からの問合せを受けるか', text: '公開ゾーンの情報を外部に知らせる役割と、社内からの再帰問合せを受ける役割を分けます。社内用のキャッシュDNSは利用元を社内に限定し、端末から直接外へ出る名前解決の要否も確認します。' },
      ],
      takeaway: '名前を調べる側、管理する側、キャッシュの有効期限の3点から障害の影響を書きます。',
      related: [{ collection: 'attacks', slug: 'dns-poisoning', label: 'キャッシュの仕組みを図解で復習する' }],
      quiz: { question: '組織が公開するドメインの正式なレコードを管理するのは？', options: ['利用者側のキャッシュDNS', 'そのゾーンの権威DNS'], answer: 1, why: '権威DNSが担当ゾーンのデータを提供します。キャッシュDNSは得た回答を一時的に保持します。' },
      sources: [{ title: 'RFC 1034 — Domain Names, Concepts and Facilities', url: 'https://www.rfc-editor.org/rfc/rfc1034.html' }],
    },
    {
      kind: 'article', slug: 'mail', name: '送信ドメイン認証とメールの転送', group: 'メール・認証',
      summary: 'メールの封筒と差出人欄を分けて、SPF・DKIM・DMARCが何を照合するかを整理します。',
      examples: [
        { paper: '2019-autumn-pm1', number: 1, section: 1, focus: 'SPFの照合に使う送信者情報' },
        { paper: '2018-spring-pm1', number: 2, section: 1, focus: '受信側から見た接続元' },
      ],
      sections: [
        { heading: 'SPFは直前の接続元に注目', text: '受信サーバは、通常はSMTPのMAIL FROMのドメインについてDNSで公開されたSPFの方針を調べ、接続元IPアドレスが許可されているかを評価します。自動転送で封筒の送信者がそのままだと、転送サーバのIPが許可されていない場合があります。' },
        { heading: 'DKIMは署名の対象に注目', text: '受信側は署名ドメインの公開鍵で、署名されたヘッダと本文の対象部分を検証します。転送だけなら検証に成功し得ますが、メーリングリストが本文に案内を追記すると結果が変わることがあります。' },
        { heading: 'DMARCは表示上の差出人と照合', text: '利用者に見えるFromのドメインと、認証に成功したSPFまたはDKIMのドメインが整合するかを確認します。似た別ドメインが自分の名前で認証に成功しても、取引先の本人だという保証にはなりません。' },
      ],
      takeaway: 'メールの経路図で受信サーバの直前を見つけ、MAIL FROM、ヘッダFrom、署名ドメインを区別します。',
      quiz: { question: '元のMAIL FROMを維持したまま外部サーバが転送。最終受信側がSPFで評価するIPは？', options: ['転送サーバの接続元IP', '送信者の端末のIP'], answer: 0, why: '最終受信側が直接SMTP接続を受けた相手は転送サーバです。' },
      sources: [{ title: 'RFC 7208 — Sender Policy Framework', url: 'https://www.rfc-editor.org/rfc/rfc7208.html' }],
    },
    {
      kind: 'article', slug: 'endpoint', name: 'サーバ証明書と接続先の確認', group: 'メール・認証',
      summary: '名前解決に成功し、通信が暗号化されていても、意図したサーバと確認するには何が必要でしょうか。',
      examples: [
        { paper: '2023-spring-pm1', number: 3, section: 2, focus: 'クラウド利用時の信頼関係' },
        { paper: '2022-autumn-pm1', number: 1, section: 1, focus: '機器が通信相手を確かめる処理' },
        { paper: '2020-october-pm1', number: 1, section: 2, focus: 'DNS設定と証明書検証の役割' },
      ],
      sections: [
        { heading: '照合の基準を決める', text: 'アプリが接続しようとしたホスト名を基準に、証明書のSANにあるDNS名と照合します。DNSで得たIPアドレスは通信先を決めるための情報です。ホスト名に対する証明書の検証も必要です。' },
        { heading: '誰がどの証明書を検証するか', text: 'TLSをプロキシで終端してから外部サービスに再接続する場合、端末とプロキシ、プロキシと外部サービスは別のTLS接続です。それぞれの接続でクライアント側が信頼する発行元、名前、有効期間を確認します。' },
      ],
      takeaway: '構成図でTLSの区間ごとに両端を囲み、検証する機器とその信頼ストアを対応付けます。',
      related: [{ collection: 'crypto-auth', slug: 'pki', label: '証明書チェーンと失効確認を復習する' }],
      quiz: { question: 'TLSを終端して再接続するプロキシ構成で、外部サービスが提示する証明書を直接受け取るのは？', options: ['社内端末', 'プロキシ'], answer: 1, why: '外部サービスとの接続ではプロキシがTLSクライアントです。社内端末は手前の接続で別の証明書を受け取ります。' },
    },
    {
      kind: 'article', slug: 'binding', name: 'SQLのバインドとアクセス制御', group: 'Webアプリ設計',
      summary: 'ログインした人が自分の注文だけを見られるように、SQLの組立てと行のアクセス制御を考えます。',
      examples: [
        { paper: '2023-spring-pm1', number: 1, section: 1, focus: '注文番号を値として渡す処理' },
        { paper: '2022-spring-pm1', number: 1, section: 3, focus: '対象レコードへのアクセス制御' },
        { paper: '2017-autumn-pm1', number: 2, section: 1, focus: 'SQL文とバインド処理' },
      ],
      sections: [
        { heading: '命令と値を別々にする', text: '注文番号はSQLテンプレートのプレースホルダに値としてバインドします。値がSQLの命令として解釈されるのを防ぐためです。列名など値として渡せない要素は、必要な選択肢をサーバ側で定義します。' },
        { heading: '見てよい注文の範囲を決める', text: '注文番号が正しくても、その注文を閲覧する権限まで示すわけではありません。サーバが認証済みの会員IDを取得し、注文番号と所有者の会員IDの両方を条件にして注文を取得します。' },
        { heading: '機能ごとに確認する', text: '一覧に他人の注文を出さない設計でも、詳細表示や更新のたびに同じ権限確認が必要です。画面の表示制御と、サーバが実際に許可する操作を対応付けます。' },
      ],
      takeaway: '入力をどうSQLに渡すか、どの行まで操作できるかを二つの観点に分けて記述します。',
      related: [{ collection: 'database', slug: 'keys', label: '行を特定するキーを確認する' }, { collection: 'crypto-auth', slug: 'sessions', label: '認証後のアクセス制御を見る' }],
      quiz: { question: '注文番号をバインド済みです。自分の注文だけを見せるには？', options: ['サーバ側で注文の所有者と認証済み会員を照合する', '注文番号が数字であることだけ確認する'], answer: 0, why: '入力形式から所有者は判断できません。誰がどの注文を参照できるかをサーバで制御します。' },
    },
    {
      kind: 'article', slug: 'csrf', name: 'セッションと操作の正当性', group: 'Webアプリ設計',
      summary: 'ブラウザが自動で送るCookieと、フォームごとに確認するCSRF対策用の情報を区別します。',
      examples: [
        { paper: '2022-autumn-pm1', number: 1, section: 3, focus: 'トークンとセッションの対応' },
        { paper: '2017-spring-pm1', number: 2, section: 2, focus: '状態を変更する処理の保護' },
      ],
      sections: [
        { heading: '本人のセッションと操作の意図', text: 'ブラウザは送信条件を満たすとCookieを自動で送ります。セッションIDだけで利用者を識別しても、アプリが用意した画面を経由して送信されたかまでは分かりません。' },
        { heading: '変更を確定する前に検証する', text: 'サーバが推測困難なトークンを発行し、セッションに対応付けてフォームに含めます。変更要求を受けたら同じセッションの値と照合し、欠落や不一致があれば処理を行いません。' },
        { heading: 'Cookieの保護も使い分ける', text: 'SameSiteはサイトをまたぐ要求へのCookie送信を制限します。Secureは安全な通信に送信を限定し、HttpOnlyはスクリプトからの読取りを制限します。保護したい操作と各属性の効果を対応付けます。' },
      ],
      takeaway: '解答には、生成する側、保持する場所、照合するタイミング、不一致時の動作を含めます。',
      related: [{ collection: 'attacks', slug: 'csrf', label: 'CSRF対策の流れを図で追う' }],
      quiz: { question: 'セッションに対応付けて発行したトークンが送られてこない変更要求では？', options: ['ログイン中なら変更する', '変更を拒否する'], answer: 1, why: 'セッションIDの確認だけでは、発行したトークンを含むフォームからの送信か確認できません。' },
    },
    {
      kind: 'article', slug: 'logs', name: '通信ログと端末の特定', group: '監視・初動対応',
      summary: '同じIPアドレスを午前と午後で別のPCが使用。通信した時点の端末を複数の記録から絞ります。',
      examples: [
        { paper: '2023-spring-pm1', number: 2, section: 2, focus: '複数のログの突合せ' },
        { paper: '2021-autumn-pm1', number: 1, section: 2, focus: '調査する時間帯の特定' },
        { paper: '2018-autumn-pm1', number: 2, section: 3, focus: 'アドレスの割当てと端末の特定' },
      ],
      sections: [
        { heading: '先に時刻をそろえる', text: 'プロキシの記録が01時10分（UTC）、端末の記録が日本時間なら、照合するのは10時10分です。機器間の時刻ずれと、接続開始と終了のどちらを記録しているかも確認します。' },
        { heading: 'その時刻の割当てを調べる', text: '送信元IPを、DHCPの貸出し開始・終了時刻と照合します。9時から12時まではPC甲、13時以降はPC乙なら、10時10分の記録はPC甲に対応します。社外から共有の変換後アドレスしか見えない場合は、ポート番号などを含む変換記録も必要です。' },
        { heading: '端末と人を分ける', text: '通信ログが示すのは観測地点での事実です。操作した人を調べるなら、端末へのログオン記録やアプリの利用者IDを照合します。共有端末や共有アカウントでは個人を断定できない場合があります。' },
      ],
      takeaway: '記録の種類、照合する列、対象時刻を明示します。ログから直接分かる事実と、追加確認が必要な推測を分けましょう。',
      quiz: { question: '動的に割り当てられるIPから昨日の端末を調べる最初の資料は？', options: ['現在の端末一覧', '昨日の該当時刻を含むDHCP割当て履歴'], answer: 1, why: '同じIPを別の端末が後で利用できます。対象時刻を含む割当て期間が必要です。' },
    },
    {
      kind: 'article', slug: 'response', name: '初動対応と証拠の保全', group: '監視・初動対応',
      summary: '端末の異常を検知したとき、通信を止める目的と、調査に必要な記録を守る目的を両立させます。',
      examples: [
        { paper: '2021-autumn-pm1', number: 3, section: 1, focus: '端末の隔離と記録の確保' },
        { paper: '2019-autumn-pm1', number: 3, section: 1, focus: 'メモリ上の証拠と被害拡大の防止' },
        { paper: '2017-autumn-pm1', number: 1, section: 4, focus: '復旧用データの保護' },
      ],
      sections: [
        { heading: '被害の拡大を抑える', text: '端末からの情報流出や他機器への影響が懸念される場合、組織の手順に従って担当者へ報告し、対象端末をネットワークから隔離します。稼働を止めることの業務影響も確認します。' },
        { heading: '失われやすい情報を見極める', text: '電源を切るとメモリ上の情報は失われます。安全を確保した上で、調査担当者が必要な記録を保全できるよう、発見時刻、対応者、実施した操作と取得した資料を残します。' },
        { heading: '復旧の条件を決める', text: '影響範囲と原因を確認し、必要な対策を施します。バックアップも影響を受けている可能性があるので、正常な世代を確かめてから復元し、業務の動作確認と監視を続けます。' },
      ],
      takeaway: '「何をするか」と「何を防ぐ、または残すためか」の組合せで答えます。',
      related: [{ collection: 'storage', slug: 'backup', label: 'バックアップの世代と復旧時点を確認する' }],
      quiz: { question: '安全に通信を隔離でき、メモリ上の記録を調査担当者が必要としています。優先するのは？', options: ['通信を隔離し、電源状態を維持して引き継ぐ', '直ちに再起動して動作確認する'], answer: 0, why: '通信を止めて拡大を抑えつつ、再起動で消える情報を保全できるようにします。' },
    },
  ],
}
