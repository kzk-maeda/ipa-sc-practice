# 支援士 過去問演習

情報処理安全確保支援士の対策用アプリです。IPA公式の午前Ⅰ（A-1）33回・990問と、支援士の午前Ⅱ（A-2）17回・425問、午後（科目B）の記述問題を演習できます。

| 科目 | 本文・解説つき | 公式冊子で演習 |
| --- | --- | --- |
| 午前Ⅰ（A-1） | 2025年春期・秋期の60問 | 2009〜2024年の31回・930問 |
| 午前Ⅱ（A-2） | 2025年秋期の25問 | 2017〜2025年の他16回・400問 |
| 午後（科目B） | — | 2025年秋期・春期の全8大問 |

「公式冊子で演習」では、IPAの公式PDFと回答欄が同じ画面に表示されます。PCでは左にPDF、右に回答欄があり、スマートフォンでは上下に並びます。本文・解説つきの問題でも「原題 PDF」から同じ画面で冊子を確認できます。PDFの閲覧にはインターネット接続が必要です。

午前の両形式は回答履歴、途中再開、要復習マークに対応します。「学習記録」で科目ごとに成績を確認できます。カテゴリ別の弱点集計と「AIに聞く」は、本文・解説つきの問題で利用できます。

トップの学習ダッシュボードに、利用者ごとの午前の延べ回答数・正答率と、午後の下書き・自己評価件数が表示されます。「演習を再開」から取り組み中の問題に戻れます。

「午後演習」では、IPAが公開した2025年秋期・春期の各4問を大問単位で選べます。設問ごとに記述し、「下書きを保存」で中断できます。「保存して解答例と照合」を選ぶと、答案の横に公式解答例が表示されます。採点講評を参照して「理解できた」「要復習」を記録できます。答案を変更すると再度自己評価できます。[IPAの令和7年度公開資料](https://www.ipa.go.jp/shiken/mondai-kaiotu/2025r07.html)

## ローカルで起動

Node.js 22 以上と npm が必要です。

```sh
npm ci
npm run setup
npm run dev
```

ブラウザで [http://127.0.0.1:8787](http://127.0.0.1:8787) を開きます。画面上部の「年度・期」で科目と年度を選び、演習を始めます。回ごとの「続きから」で最初の未回答問題に戻れます。

TypeScript と Hono で HTML をサーバー側で描画し、回答は Wrangler のローカル D1（`.wrangler/state/`）に保存します。ローカルでは開発用の固定利用者を使います。Cloudflare アカウントや API キーは不要です。

`npm run dev` は、公式冊子を取得するローカルサービスも起動します。サービスは Node.js で IPA に接続し、必要に応じて `HTTPS_PROXY` と `NO_PROXY` を使います。

## AIに聞く

採点後の「AIに聞く」で定型質問や自由入力を送れます。ローカルの既定設定は、用意済みの解説を返すスタブです。実際のAIをローカルで使う場合は、`.dev.vars.local` に `OPENAI_API_KEY` を設定し、`npm run setup` の後に次を実行します。

```sh
npm run dev -- --var AI_MODE:openai
```

OpenAI Responses APIには現在の問題・公式正答・選択した回答と直近の会話を送ります。会話はD1に保存し、問題ごとに削除できます。保存期限は30日です。クラウドで有効にする方法は[Cloudflare構成管理の手順](infra/cloudflare/README.md)を参照してください。

アプリは既定で1日の質問回数や月間費用を制限しません。別の問題の回答を待っている間も質問できます。同じ送信IDの再送ではAIを再実行しません。

チャット欄には自分の推論費用を米ドルで表示します。

- **次の質問** は問題文、会話履歴、入力した質問、最大出力を使った高めの見積もりです。入力途中の質問はブラウザ内で計算します。
- **今月の累計** は日本時間で今月に送信し、回答を保存できた分の概算です。使用量が取得できた場合は設定単価を掛け、取得できなかった場合は送信時の見積もりを使います。会話を削除しても集計は残ります。
- **月末の予測** は今月の累計を当日までの暦日数で割り、今月の日数を掛けたものです。失敗や通信中断で使用量の記録が残らなかった分など、実際の請求と差が出ることがあります。

## Cloudflareの構成管理

検証・本番それぞれのD1、R2、AccessをTerraformで管理し、その出力からWorkerのWrangler設定を生成します。[Cloudflare構成管理の手順](infra/cloudflare/README.md)

## AWSへのデプロイ

既存のAWS環境は、GitHub ActionsのOIDCロールを一度設定すると、`main` の更新に合わせてテスト・DBマイグレーション・ECSへの配信を自動実行できます。[自動デプロイの初回設定](infra/aws/README.md#main-マージ後の自動デプロイ)

AWS版はCognitoのメール登録とCloudflare Zero Trust Accessの許可リストを組み合わせます。演習履歴はAurora Serverless v2に保存し、「AIに聞く」はAmazon BedrockのErgoを使います。PRごとのAuroraブランチも設定できます。[AWSの初回デプロイと利用者登録](infra/aws/README.md)

既存環境を更新する際は、新しいイメージのマイグレーションタスクで `bash scripts/aws/migrate.sh` を実行し、成功を確認してからアプリの新バージョンを配信します。午後の答案はAuroraの `afternoon_work` に保存します。

## 検証

```sh
npm run check
npm test
npx playwright install webkit
npm run test:e2e
```

Playwright はテスト専用の D1 を作成します。iPhone 13 相当の WebKit で JavaScript を無効にし、午前Ⅰの2025年春期の全30問、午前Ⅱの2025年秋期の全25問、公式冊子での採点と再開、科目別の学習記録、D1 の再送と競合、午後の下書き・解答例との照合・自己評価、トップ画面への反映を確認します。Linux で WebKit のシステム依存が不足する場合は `npx playwright install --with-deps webkit` で用意できます。

## 教材の出典と確認

- 年度・期はIPAの掲載見出しに基づきます。各回の問題冊子と解答のURL、SHA-256、問ごとのPDFページを `src/corpus/a1-sources.json` と `src/corpus/a2-sources.json` に記録しています。午前Ⅰの2022年春期の正答は画像の解答表から照合し、元PDFのSHA-256に固定しています。[IPAの過去問題一覧](https://www.ipa.go.jp/shiken/mondai-kaiotu/)
- 2025年の午前Ⅰ春期・秋期と午前Ⅱ秋期は、本文を原題と照合して記号・改行などを画面向けに整え、図表11点を切り出して内容をテキストでも記載しています。解説とカテゴリ分類はアプリ用に作成しました。[IPAの2025年度掲載資料](https://www.ipa.go.jp/shiken/mondai-kaiotu/2025r07.html) ・ [過去問題の利用条件](https://www.ipa.go.jp/shiken/faq.html)
- 公式資料の再取得と照合には Python 3 と Poppler の `pdftotext` が必要です。リポジトリ直下で `python scripts/corpus/catalog.py --subject a1 --refresh` または `python scripts/corpus/catalog.py --subject a2 --refresh` を実行します。照合結果と保存済みマニフェストに差分がある場合は終了コードで知らせます。図表の再生成は PyMuPDF と Pillow を用意して `python scripts/corpus/rebuild.py` を実行します。

午後の公式資料のURLとSHA-256、大問の開始ページ、設問数は `src/corpus/afternoon-sources.json` に記録しています。
