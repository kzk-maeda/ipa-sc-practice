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
- 「AIに聞く」は採点後の本文付き問題で、タスクロールからBedrockの `us.amazon.ergo-1.0` を呼び出します。既定の予約枠は1人1日20回、環境全体で月5 USD相当です。予約時は入力のキャッシュ書き込みも見込み、応答後は通常の入出力とキャッシュの読み書きを各単価で精算します。これは推論の概算枠です。Fargate、IPv4、Auroraとブランチ、ストレージ、ログ等の料金は別に発生します。
- AI履歴の期限切れデータは、稼働中のアプリが毎日3時（日本時間）にまとめて削除します。自動停止したAuroraへの接続は1回につき最大45秒待ち、接続確立時の一時エラーを再試行します。
- 更新時は新しいイメージを登録し、まず `migration_image_digest` だけを新しいダイジェストにして適用します。稼働中のバージョンと互換性のある変更をマイグレーションし、成功後に `image_digest` を同じ値に更新して適用します。互換性のない変更は先に `serve = false` でタスクを停止し、停止完了後に実行します。
- Ohio用のRDS CAバンドルはコンテナに同梱し、接続時にサーバー名と証明書を検証します。AWSのCA更新時はバンドルを更新し、イメージを再配備します。[RDSのCAバンドル](https://truststore.pki.rds.amazonaws.com/us-east-2/us-east-2-bundle.pem)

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
