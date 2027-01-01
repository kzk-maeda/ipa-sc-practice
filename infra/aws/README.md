# AWSへのデプロイ

演習と「AIに聞く」をオハイオ（`us-east-2`）で動かす構成です。利用者は専用URLからCognitoに登録し、確認コードでメールアドレスを検証します。Cloudflare Zero Trust Accessが、Cognitoで認証した利用者のうち `allowed_emails` に含まれる人にだけ演習を許可します。演習・PDF・静的ファイル・回答APIのすべてに適用されます。

Cloudflare TunnelはECS Fargateから外向きに接続します。タスクの受信ポートはすべて閉じ、アプリはタスク内の `127.0.0.1:8080` で待ち受けます。コネクタとアプリの両方が、このAccessアプリ用の署名済みJWTを検証します。Aurora PostgreSQL 17 Serverless v2はプライベートサブネットに配置し、演習アプリはIAM認証で接続します。AWS版は新しいDBで開始します。既存のD1にある演習履歴の移行は別作業です。

## 初回デプロイ

リポジトリ直下で実行します。Terraform 1.11以上、AWS CLI v2、Docker Buildx、Bash、jqを使います。

1. AWSの対象アカウントで、リージョンに関する組織ポリシーがBedrockの米国内クロスリージョン推論を許可していることを確認します。次のコマンドで利用可能なAurora 17のバージョンとErgoプロファイルを確認できます。Auroraは最小0 ACUをサポートするバージョンを選びます。[Auroraの対応バージョン](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html)・[Ergoモデルカード](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html)

   ```sh
   export AWS_REGION=us-east-2
   aws rds describe-orderable-db-instance-options --engine aurora-postgresql \
     --db-instance-class db.serverless \
     --query "OrderableDBInstanceOptions[?starts_with(EngineVersion, '17.')].EngineVersion" --output text
   aws bedrock get-inference-profile --inference-profile-identifier us.amazon.ergo-1.0
   ```

2. Cloudflareの既存ゾーン `kzk-maeda.com` を使います。初回の適用で、Terraformが `ipa.kzk-maeda.com` にAccessポリシーとTunnelのルートを設定し、`ipa` のCNAMEを作成します。宛先は `<Tunnel ID>.cfargotunnel.com`、プロキシは有効です。事前に同名のレコードやWorkerのカスタムドメインが使われていないことを確認します。この経路にはCloudFrontのAlternate domain name（alias）の設定は不要です。

   `CLOUDFLARE_API_TOKEN` には対象アカウントのAccess Apps and Policies、Access Organizations, Identity Providers, and Groups、Cloudflare Tunnelの編集権限と、対象ゾーンのZone読み取り・DNS編集権限を付与します。TerraformはアカウントIDとゾーン名からゾーンIDを取得します。ゾーンIDを直接指定する場合は `cloudflare_zone_id` を設定できます。AWSには対象環境を管理する認証情報を設定します。
3. 非公開・バージョニング有効のTerraform state用S3バケットを用意し、次の `YOUR_STATE_BUCKET` を実名に置き換えます。stateと保存済みplanにはCognitoクライアントシークレット、Tunnelトークン、許可メールが含まれます。stateは暗号化とロックを有効にして保存し、バケットへのアクセスは配備担当者に限定します。

   ```sh
   terraform -chdir=infra/aws init \
     -backend-config="bucket=YOUR_STATE_BUCKET" \
     -backend-config="key=ipa-sc/staging/terraform.tfstate" \
     -backend-config="region=us-east-2"
   cp infra/aws/environment.tfvars.example infra/aws/terraform.tfvars
   ```

4. `terraform.tfvars` にCloudflareのアカウントID、Zero Trustのチーム名、許可メール、利用可能なAuroraのエンジンバージョンを設定します。既定の `name = "ipa-sc-staging"` はCognitoのログイン用ドメインにも使います。初回は `image_digest = null` と `serve = false` で適用し、ECR・Aurora・Cognito・Access・Tunnel・DNSレコードを作成します。この時点からAWSの利用料金が発生します。

   ```sh
   terraform -chdir=infra/aws plan -out=bootstrap.tfplan
   terraform -chdir=infra/aws apply bootstrap.tfplan
   ```

5. 配備するコミットからアプリとマイグレーションを含むイメージをECRに登録します。タグは変更不可のため、既に登録したコミットは同じダイジェストを利用します。

   ```sh
   repo=$(terraform -chdir=infra/aws output -raw repository_url)
   tag=$(git rev-parse HEAD)
   aws ecr get-login-password | docker login --username AWS --password-stdin "${repo%%/*}"
   docker buildx build --platform linux/amd64 --provenance=false --push -t "$repo:$tag" .
   aws ecr describe-images --repository-name "${repo#*/}" --image-ids imageTag="$tag" \
     --query 'imageDetails[0].imageDigest' --output text
   ```

6. 出力された `sha256:…` を `image_digest` に設定し、`serve = false` のままタスク定義を反映します。次のスクリプトはVPC内でマイグレーションを実行し、タスクの終了コードを確認します。DBの管理者資格情報を取得できるのはマイグレーション用のタスクロールです。

   ```sh
   terraform -chdir=infra/aws apply
   bash scripts/aws/migrate.sh
   ```

7. 成功したら `serve = true` で再度適用します。`terraform -chdir=infra/aws output -raw app_url` のURLを開き、Cognitoの「Sign up」で登録、メールの確認、ログインの順に進みます。許可メールで問題の採点と「AIに聞く」を試し、別のブラウザセッションで許可リスト外の確認済みアカウントがAccessに拒否されることを確認します。AWS側の実行ログはCloudWatch Logsの `/ecs/<name>` にあります。

## Aurora PostgreSQL 17 の手動アップグレード後に確認すること

1. **Aurora and RDS → Databases → 対象クラスター → Configuration** で、更新完了後の **Engine version** を確認します。既存環境の Git 管理外の `infra/aws/terraform.tfvars` は `engine_version` だけをこの値に合わせます。`environment.tfvars.example` の 17.11 は [S3 Tables の外部参照](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/query-iceberg-and-parquet-data.html)に対応する 17 系の最小バージョンです。実環境の設定ファイルを例で上書きすると、配信中のイメージやサービスの設定も変わります。
2. 既存環境と同じ backend、workspace、変数で `terraform -chdir=infra/aws plan` を実行します。クラスターと Writer に意図しないバージョン変更や再作成が出たら、適用せず接続先と入力値を確認します。古い保存済み plan は使いません。
3. **RDS Query Editor** で対象 DB（既定は `practice`）に接続します。Data API は 1 回に 1 文を受け付けます。`Only one sql statement is allowed` が出たら、エディターの内容を次の 1 文に置き換えて実行します。

```sql
SELECT current_database()::text AS db_name,
       aurora_version() AS aurora_version,
       current_setting('server_version') AS postgres_version,
       current_setting('aurora_analytics.enabled', true) AS analytics_enabled,
       ext.name IS NOT NULL AS analytics_available,
       ext.default_version,
       ext.installed_version
FROM (VALUES ('aurora_analytics')) AS requested(name)
LEFT JOIN pg_available_extensions AS ext ON ext.name::text = requested.name;
```

拡張が提供されていなくても 1 行返ります。`analytics_available` が false なら、接続先と対応バージョンを確認します。true でも `installed_version` が NULL なら接続中の DB では未導入です。`analytics_enabled` はクラスターパラメーターの設定で、未認識の場合は NULL です。[有効化と導入](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-analytics-getting-started.html)は別途行います。SQL の `aurora_version()` はパッチ番号まで返すことがあるため、Terraform には RDS の Engine version を使います。

## main マージ後の自動デプロイ

既存のECSサービスに一度設定すると、`main` の更新ごとに GitHub Actions の **Deploy application to AWS** が走ります。PRではテスト、マージ後は対象コミットを改めてテストして配信します。

### 初回設定

1. CI/CDを追加するブランチを、普段この環境にTerraformを適用する端末でチェックアウトします。既存のS3 backend・workspace・tfvarsを使い、`serve`、`on_demand`、現在の `image_digest` を引き継ぎます。`terraform.tfvars` に `enable_main_deploy = true` を追加します。AWSアカウントにGitHub ActionsのOIDCプロバイダーが既にある場合は、配信専用の参照先として、その ARN を `main_deploy_oidc_provider_arn` に指定します。PR ブランチ自動化用に `github_oidc_provider_arn` が設定済みならその値を引き継ぎます。どちらも未指定の場合は Terraform がプロバイダーを作成します。
2. リポジトリ直下で次を実行します。planで対象が既存の環境であることと、アプリのイメージ・稼働設定を確認してください。Terraformが配信用IAMロールを作成します。ロールの信頼条件はこのリポジトリの `refs/heads/main` とSTSのaudienceです。

   ```sh
   npm ci
   bash scripts/aws/build-controller.sh
   terraform -chdir=infra/aws plan -out=deploy-setup.tfplan
   terraform -chdir=infra/aws apply deploy-setup.tfplan
   ```

3. Actions変数を登録できるGitHubアカウントで実行します。配信ジョブはOIDCでAWSの一時認証情報を取得します。

   ```sh
   gh variable set AWS_DEPLOY_ROLE_ARN --body "$(terraform -chdir=infra/aws output -raw main_deploy_role_arn)"
   gh variable set AWS_DEPLOY_STACK --body "$(terraform -chdir=infra/aws output -raw ecs_cluster)"
   ```

4. CI/CDを追加するPRを先にマージし、Actionsで `Deploy application to AWS` の成功を確認します。その後、アプリ変更のPRをマージします。GitHubでこのリポジトリに書き込める人のうち、配信を許可する人だけが `main` を更新できるようにブランチ保護を設定できます。

### 配信と再実行

- GitコミットSHAをタグにしてlinux/amd64イメージをECRに登録します。同じコミットの再実行時は登録済みのダイジェストを使います。
- 同じイメージで既存VPC内にマイグレーションタスクを起動します。終了コード0を確認してから、ECSサービスの `study` コンテナをそのダイジェストへ更新します。Tunnel設定・Access・Cognitoは既存の構成を使います。サービスが安定し、指定のタスク定義が選ばれたことを確認して配信成功とします。
- 配信は直列です。オンデマンドで希望タスク数が0の場合は、次のアクセスで新しい版が起動します。旧版が稼働中でも適用できるDB変更をマージしてください。アプリのロールバック後も、成功済みのDB変更は残ります。
- マイグレーション失敗時はActionsに出力されたタスクARNとCloudWatch Logsの `/ecs/<name>` を確認してください。原因を修正した後は最新の `main` から再実行できます。

  ```sh
  gh workflow run aws-deploy.yml --ref main
  ```

- 自動配信中はリリースと同時に手動のTerraform変更を適用するのを避けます。インフラ変更時のTerraformはECSサービスが参照するイメージを引き継ぎます。手動配信に戻すときは、現在のイメージのダイジェストを `image_digest` に設定し、`migration_image_digest` も整合させてから `enable_main_deploy = false` を適用してください。

## ステージングのWeb検索と復習提案

[staging-ai.tfvars](staging-ai.tfvars) には、`ipa-sc-staging` で有効にした Web 検索と復習提案の設定を保存しています。アプリの配信と DB マイグレーションが完了したら、既存のステージング用の backend と `terraform.tfvars` を使います。以降のインフラ変更でも、リポジトリ直下で次のように設定ファイルを指定してください。

```sh
terraform -chdir=infra/aws plan -var-file=staging-ai.tfvars -out=staging.tfplan
```

対象の環境と差分を確認し、意図しない変更がなければ `terraform -chdir=infra/aws apply staging.tfplan` で適用します。すでに両機能が有効な場合、このファイルを使うためだけの再適用は不要です。

`staging-ai.tfvars` は自動では読み込まれません。`-var-file` で指定すると、同じ項目が `terraform.tfvars` にあってもこちらが優先されます。ステージングで片方を停止する場合は、該当する値を `false` に変更します。アカウント情報や許可メールは引き続き Git 管理外の `terraform.tfvars` に保存してください。

## 解答後のチャットでWeb検索を使う（任意）

午前Ⅰ・Ⅱの「AIに聞く」で、Ergo が質問に応じて [Bedrock Web Search](https://docs.aws.amazon.com/bedrock/latest/userguide/web-search.html#web-search-cris) を使えます。計算や読解は教材で説明し、法改正や規格の確認、出典を求められた場合は IPA、e-Gov、RFC Editor、NIST などの一次資料を調べるよう指示します。検索の要否はモデルが判断します。出題時点の公式正答は教材のものを使います。

1. アプリを配信し、追加マイグレーション `005_ai_web_evidence.sql` の適用を確認します。既存の `ai_requests` に出典用の NULL 許容列が加わります。検索は既定で無効です。
2. 個別に有効化する場合は、`terraform.tfvars` に `enable_bedrock_web_search = true` を設定します。配信が完了してから、既存の手順で Terraform の計画を確認し適用します。アプリのタスクロールに [検索・キャッシュ参照権限](https://docs.aws.amazon.com/bedrock/latest/userguide/security-web-search.html) とデフォルトプロジェクトの推論権限が加わり、ECS に `BEDROCK_WEB_SEARCH=true` が設定されます。main の自動配信だけではこの設定は変わりません。
3. 採点後の質問欄で検索単価が表示されることを確認します。法令問題で「根拠となる条文を e-Gov で確認して、出題当時との違いも説明して」と質問し、出典と本文を照合します。再読み込み後も同じ出典が残ることを確認します。無効に戻すには `false` で再適用します。

有効時はオハイオの `bedrock-runtime` の Responses API をタスクロールで署名して呼び出します。追加の API キーは不要です。`store: false` と `external_web_access: false` を指定し、AWS の検索インデックスとキャッシュを使います。最新の改正や未収録の資料を取得できないことがあります。対象ドメインは [sourceDomains](../../src/ai/web.ts) にまとめています。引用情報のある HTTPS リンクを本文と分けて保存・表示し、会話と一緒に削除します。検索語とページ全文はアプリの DB には保存しません。

[料金](https://aws.amazon.com/bedrock/pricing/)は推論に加えて 1,000 回の検索につき 12 米ドルです。次の質問の見積もりには可変の検索料と検索結果の入力分を含めず、検索単価を併記します。月間累計と予測には、応答の検索 ID 数を使った概算を含めます。引用だけが返ったときは 1 回と見積もるため、請求と異なる場合があります。検索回数を事前に確定できないため、`AI_MONTHLY_BUDGET_USD` が正の場合は従来の検索なしの経路を使います。午後の答案添削と代替モデルでも検索しません。

<a id="strands-review"></a>
## 解答後の復習提案を有効にする（任意）

既定では無効です。個別に有効化する場合は、アプリと DB のマイグレーションを配信した後、`terraform.tfvars` に `enable_strands_review = true` を設定し、既存の手順で計画を確認して適用します。ECS タスクに `STRANDS_REVIEW=true` が加わります。既存の Ergo のストリーミング推論権限を使います。Web 検索の有効化や追加の IAM 権限は不要です。無効に戻すには `false` で再適用します。保存済み提案の再表示と削除は引き続き可能です。

- 午前Ⅰ・Ⅱの採点後に「履歴から次の復習を選ぶ」を押したときだけ、[Strands Agents SDK](https://strandsagents.com/) で Ergo を呼び出します。既存の解説や午後添削とは独立しています。
- 今回の設問、正答、本人の解答、入力した希望と、同じ科目の分野別集計、今日の復習候補（最大8問）、対応教材の要約を使います。別の会話や冊子の転記は渡しません。検索は行わず、後続の通常解説にも提案のやりとりを渡しません。
- 1件で90秒、推論3回、参照ツール4回までです。候補なしなら推論を省略します。応答中断や候補の検証失敗時は追加モデルを呼ばず、アプリで選んだ候補を表示します。
- 提案前の金額は入力4,000、出力1,600トークンを3回とした例です。実際の集計には取得できた使用量とキャッシュ分を反映し、途中の失敗でも判明分を含めます。月額予算を設定した環境では提案を無効にします。日次・月額制限の既定値は引き続きなしです。
- 表示内容と提案時点の根拠は会話削除または30日で消去し、使用量と料金は90日保持します。ツールの入出力や推論途中の文章は保存しません。

## Ergo が混雑したときの代替モデル（任意）

既定は Ergo のみです。米国内の Amazon Nova へ切り替えるには、Ohio から `ConverseStream` で利用できる推論プロファイルを選びます。`aws bedrock get-inference-profile --region us-east-2 --inference-profile-identifier us.amazon.nova-lite-v1:0` などで対象モデルと推論先を確認し、[Bedrock の料金](https://aws.amazon.com/bedrock/pricing/)を確認してください。

`terraform.tfvars` の `bedrock_fallback` に以下の項目を持つオブジェクトを指定し、Terraform の変更を適用します。アプリのタスクロールに対象プロファイルと対応する基盤モデルのストリーミング権限が加わります。無効化する場合は `null` に戻して適用します。

| 項目 | 設定値 |
| --- | --- |
| `model` | 米国内のバージョン付き Amazon Nova プロファイル ID（例 `us.amazon.nova-lite-v1:0`） |
| `max_output_tokens` | モデルが対応する出力上限。1〜8192、既定は 2048 |
| `input_usd_per_million`、`output_usd_per_million` | 入力・出力の 100 万トークン当たりの米ドル単価 |
| `cache_read_usd_per_million`、`cache_write_usd_per_million` | キャッシュ読込・書込の同単価。非対応なら入力単価を指定 |

有効時は SDK の自動再試行を止め、Ergo が応答ストリーム開始前に `ThrottlingException`、`ServiceUnavailableException`、`ModelNotReadyException` を返したときだけ、同じ制限時間内に一度だけ切り替えます。接続断、タイムアウト、権限不足、ストリーム開始後の失敗では再送しません。代替モデルにも同じ教材・解答・直近の会話・質問を送るため、機密情報を入力しないでください。外部 API キーは不要です。

次の質問の見積もりと任意の月間予算には両モデルのうち高い方を使い、1 回分を予約します。回答には使用したモデルを表示し、累計はそのモデルの単価と使用量（不明ならそのモデルの見積もり）で計算します。

## アクセス時だけ Fargate を起動する

DB 初期化後、`serve = true` と `on_demand = true` を指定すると、許可された利用者がいつもの URL を開いたときに ECS タスクが起動します。待機画面は8秒おきに同じ URL を開き直します。回答 POST は自動再送しません。演習画面を表示している間は4分おきに利用を記録し、最後の利用から60分経過した後、次の5分間隔のチェックで停止します。JavaScript を無効にした場合はページ遷移や回答が利用記録になります。

1. Cloudflare の配備用トークンに、このアカウントの Workers Scripts 編集と対象ゾーンの Workers Routes 編集を追加します。
2. リポジトリ直下で以下を実行します。`zip` が必要です。Lambda の ZIP は各 checkout・ソース更新後に生成してください。

   ```sh
   npm ci
   bash scripts/aws/build-controller.sh
   ```

3. この版のアプリイメージを ECR に登録し、`image_digest` を設定します。起動時にも期限切れの AI 履歴を整理するためです。既存環境は `serve = true` のまま `on_demand = true` を追加し、`terraform -chdir=infra/aws plan` で差分を確認して適用します。初回デプロイでは従来どおり DB マイグレーション完了後に有効化します。
4. ログインして演習・採点を確認します。タブを閉じて約65分後に ECS の希望数・実行数が0になり、同じ URL への再アクセスで1に戻ることを確認します。常時起動に戻すには `on_demand = false`、起動受付ごと停止するには `serve = false` を適用します。

Worker が利用通知を送ると、Lambda は Access JWT の署名、発行元、有効期限、アプリの audience を検証します。認証済みの通知と EventBridge の停止判定を SQS FIFO の同じグループで処理し、ECS サービスのタグに最終利用時刻を保存します。DB と Tunnel は従来どおり非公開です。停止中も定期チェックやストレージの費用が発生します。

## 利用者・モデル・更新の運用

- アクセス許可の追加・削除は `allowed_emails` を変更してTerraformで適用します。直ちに利用を止める場合はCloudflare Zero Trustで対象者の既存セッションも失効させます。Cognitoの標準メール配信には日次送信枠があるため、多人数への登録メールはCognitoのSES設定で運用します。
- 「AIに聞く」は採点後の午前問題で、タスクロールからBedrockの `us.amazon.ergo-1.0` を呼び出します。公式冊子では端末で読み取り・修正した問題文を送ります。既定では日次の回数制限と月間予算の制限はありません。必要な場合は、環境変数 `AI_DAILY_LIMIT`（1人1日あたりの回数）と `AI_MONTHLY_BUDGET_USD`（環境全体の月間予算）に正の値を個別に指定できます。未設定または0で無制限です。
- チャット欄に次の質問の見積もり、本人の今月の累計、月末の予測を表示します。事前の見積もりは最大出力と入力のキャッシュ書き込みを見込み、応答後は取得できた入出力とキャッシュの使用量に単価を掛けます。Fargate、IPv4、Auroraとブランチ、ストレージ、ログ等の料金は別に発生します。
- AI履歴の期限切れデータは、稼働中のアプリが毎日3時（日本時間）にまとめて削除します。自動停止したAuroraへの接続は1回につき最大45秒待ち、接続確立時の一時エラーを再試行します。
- 手動配信の場合は新しいイメージを登録し、まず `migration_image_digest` だけを新しいダイジェストにして適用します。稼働中のバージョンと互換性のある変更をマイグレーションし、成功後に `image_digest` を同じ値に更新して適用します。互換性のない変更は先に `serve = false` でタスクを停止し、停止完了後に実行します。
- Ohio用のRDS CAバンドルはコンテナに同梱し、接続時にサーバー名と証明書を検証します。AWSのCA更新時はバンドルを更新し、イメージを再配備します。[RDSのCAバンドル](https://truststore.pki.rds.amazonaws.com/us-east-2/us-east-2-bundle.pem)

## 月間のAWS料金をメールで確認する

通知は初期状態では無効です。必要な場合だけ、Git管理外の `terraform.tfvars` に予算額（米ドル）と通知先を指定し、Terraformで反映します。

```hcl
billing_alert = {
  amount_usd = 30
  email      = "learner@example.net"
}
```

AWS Budgets がこのアカウントで集計する全サービスが対象です。同じアカウントの別アプリの料金も含みます。実績が予算の80%を超えたときと、月末予測が100%を超えたときに通知します。アプリの利用やリソースの稼働は止まりません。請求データの更新には遅延があり、利用履歴が足りない間は予測が出ない場合があります。通知先はTerraformのstateにも保存されます。無効に戻すには `billing_alert = null` を反映します。

## AuroraのPR用ブランチ

Aurora Database Branchesのプレビューを使います。ブランチには作成時の親データが含まれるため、以下の自動化は検証データを持つステージング環境に設定します。各ブランチは独立した読み書き用エンドポイント、最大2 ACU、有効期間24時間です。[Auroraの対応リージョン・制限](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-branching-limitations.html)

1. AWSのGitHub Actions OIDCプロバイダーのARNを `github_oidc_provider_arn` に設定します。このリポジトリのIAM信頼ポリシーはGitHubが発行する `repo:kzk-maeda@18380243/ipa-sc-practice@1465586136:environment:aurora-branches` と完全一致するトークンを許可します。他のリポジトリでは `gh api repos/OWNER/REPO/actions/oidc/customization/sub --jq .sub_claim_prefix` でプレフィックスを確認し、先頭の `repo:` を除いた値を `github_repository` に設定して適用します。
2. GitHubに環境 `aurora-branches` を作成し、デプロイ可能なブランチを保護された `main` に限定します。リポジトリのActions変数 `AURORA_BRANCH_ROLE_ARN` と `AURORA_CLUSTER` にTerraform出力 `pr_role_arn`、`db_cluster` をそれぞれ設定し、`AURORA_BRANCHES_ENABLED=true` にします。
3. ワークフローが `main` に入ると、同一リポジトリのPRを開いた時・更新時に `pr-<番号>` を作成または再利用し、クローズ時に削除します。期限切れのブランチは次の更新時に作り直します。AWS資格情報を使うジョブはベース側のコードだけを実行します。
4. レビュー済みイメージを `migration_image_digest` に指定して適用後、例えば `bash scripts/aws/migrate.sh 123` でPR 123のブランチに対してマイグレーションを実行できます。引数なしの実行先は親DBです。ブランチの変更は親DBへ自動反映されません。

## クラウドリソースを作らずに検証

```sh
npm ci
bash scripts/aws/build-controller.sh
terraform -chdir=infra/aws init -backend=false
terraform -chdir=infra/aws validate
terraform -chdir=infra/aws test
npm run check
npm run build:aws
PG_TEST_URL=postgres://USER:PASSWORD@localhost:5432/TEST_DB npm test
```

PostgreSQLの統合テストは書き込み可能なテストDBで実行します。一時スキーマに演習記録とAI予算の予約を作成し、終了時に削除します。Terraformテストはモックプロバイダーでネットワーク、Accessの許可条件、Cognito登録の設定を検証します。
