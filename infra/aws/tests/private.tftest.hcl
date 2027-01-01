mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["us-east-2a", "us-east-2b"] }
  }
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
}
mock_provider "cloudflare" {
  mock_data "cloudflare_zone" {
    defaults = { id = "00000000000000000000000000000003" }
  }
}

variables {
  enable_main_deploy            = false
  main_deploy_oidc_provider_arn = null
  cloudflare_account_id         = "00000000000000000000000000000001"
  access_team_name              = "example-team"
  engine_version                = "17.11"
  allowed_emails                = ["learner@example.net"]
  cloudflared_image             = "cloudflare/cloudflared@sha256:bf723075c9a1a35e785bdcac0e8420f504e8074cc65784ed03300b8219aafadc"
  image_digest                  = "sha256:0000000000000000000000000000000000000000000000000000000000000001"
  serve                         = false
}
run "budget_disabled_by_default" {
  command = plan
  assert {
    condition     = length(aws_budgets_budget.monthly) == 0
    error_message = "Do not configure a budget without an explicit request."
  }
}

run "notify_on_actual_and_forecast" {
  command = plan
  variables {
    billing_alert = { amount_usd = 30, email = "learner@example.net" }
  }
  assert {
    condition = (
      aws_budgets_budget.monthly[0].time_unit == "MONTHLY" &&
      aws_budgets_budget.monthly[0].limit_unit == "USD" &&
      aws_budgets_budget.monthly[0].limit_amount == "30" &&
      { for n in aws_budgets_budget.monthly[0].notification : n.notification_type => n.threshold } == { ACTUAL = 80, FORECASTED = 100 } &&
      alltrue([for n in aws_budgets_budget.monthly[0].notification :
        n.threshold_type == "PERCENTAGE" && n.comparison_operator == "GREATER_THAN" &&
        n.subscriber_email_addresses == toset(["learner@example.net"])
      ])
    )
    error_message = "Email the requested recipient at 80% actual and 100% forecasted monthly cost."
  }
}

run "reject_invalid_budget" {
  command = plan
  variables {
    billing_alert = { amount_usd = 0, email = "learner@example.net" }
  }
  expect_failures = [var.billing_alert]
}

run "reject_invalid_recipient" {
  command = plan
  variables {
    billing_alert = { amount_usd = 30, email = "invalid" }
  }
  expect_failures = [var.billing_alert]
}

run "private_origin_and_signup" {
  command = plan
  variables {
    cloudflare_zone_id = "00000000000000000000000000000002"
    hostname           = "aws-study.example.net"
  }
  assert {
    condition     = length(aws_iam_role_policy.bedrock_fallback) == 0 && length(local.bedrock_fallback_env) == 0
    error_message = "The default task must have neither fallback permissions nor configuration."
  }
  assert {
    condition     = length(data.cloudflare_zone.app) == 0 && cloudflare_dns_record.app.zone_id == var.cloudflare_zone_id && cloudflare_dns_record.app.name == var.hostname
    error_message = "An explicit zone ID and hostname must continue to work without zone discovery."
  }
  assert {
    condition = (
      length(aws_security_group.tasks.ingress) == 0 &&
      !aws_rds_cluster_instance.writer.publicly_accessible &&
      aws_rds_cluster_instance.writer.instance_class == "db.serverless" &&
      aws_rds_cluster.study.iam_database_authentication_enabled &&
      cloudflare_dns_record.app.proxied &&
      cloudflare_zero_trust_tunnel_cloudflared_config.study.config.ingress[0].service == "http://127.0.0.1:8080" &&
      cloudflare_zero_trust_tunnel_cloudflared_config.study.config.ingress[0].origin_request.access.required &&
      cloudflare_zero_trust_tunnel_cloudflared_config.study.config.ingress[1].service == "http_status:404"
    )
    error_message = "The app and database must have private ingress."
  }
  assert {
    condition = (
      cloudflare_zero_trust_access_policy.learners.decision == "allow" &&
      toset([for rule in cloudflare_zero_trust_access_policy.learners.include : rule.email.email]) == var.allowed_emails &&
      length(cloudflare_zero_trust_access_application.study.allowed_idps) == 1 &&
      length(cloudflare_zero_trust_access_policy.learners.require) == 1 &&
      !aws_cognito_user_pool.learners.admin_create_user_config[0].allow_admin_create_user_only &&
      contains(aws_cognito_user_pool.learners.auto_verified_attributes, "email") &&
      aws_ecs_service.app[0].desired_count == 0
    )
    error_message = "Signup must use email verification and admission must use the configured Access allowlist."
  }
  assert {
    condition = (
      toset(cloudflare_zero_trust_access_identity_provider.cognito.config.scopes) == toset(["openid", "email", "profile"]) &&
      toset(cloudflare_zero_trust_access_identity_provider.cognito.config.scopes) == toset(aws_cognito_user_pool_client.access.allowed_oauth_scopes)
    )
    error_message = "Cognito must accept the scopes requested by Cloudflare Access."
  }
}

run "nova_fallback" {
  command = plan
  variables {
    bedrock_fallback = {
      model                       = "us.amazon.nova-lite-v1:0"
      input_usd_per_million       = 1
      output_usd_per_million      = 2
      cache_read_usd_per_million  = 3
      cache_write_usd_per_million = 4
    }
  }
  assert {
    condition = (
      jsondecode(local.bedrock_fallback_env.BEDROCK_FALLBACK) == {
        model     = "us.amazon.nova-lite-v1:0", maxOutputTokens = 2048,
        inputRate = 1, outputRate = 2, cacheReadRate = 3, cacheWriteRate = 4
      } &&
      jsondecode(aws_iam_role_policy.bedrock_fallback[0].policy).Statement[0].Action == "bedrock:InvokeModelWithResponseStream" &&
      toset(jsondecode(aws_iam_role_policy.bedrock_fallback[0].policy).Statement[0].Resource) == toset([
        "arn:aws:bedrock:us-east-2:123456789012:inference-profile/us.amazon.nova-lite-v1:0",
        "arn:aws:bedrock:us-*::foundation-model/amazon.nova-lite-v1:0"
      ])
    )
    error_message = "Only the configured profile and its foundation model may be streamed."
  }
}

run "reject_wildcard_model" {
  command = plan
  variables {
    bedrock_fallback = {
      model                       = "us.amazon.nova-*"
      input_usd_per_million       = 1
      output_usd_per_million      = 2
      cache_read_usd_per_million  = 3
      cache_write_usd_per_million = 4
    }
  }
  expect_failures = [var.bedrock_fallback]
}

run "bootstrap_ipa_domain" {
  command = plan
  variables {
    image_digest = null
  }
  override_resource {
    target          = cloudflare_zero_trust_tunnel_cloudflared.study
    override_during = plan
    values          = { id = "2cd6d620-f089-4f2b-8464-125497a67890" }
  }
  assert {
    condition     = aws_cognito_user_pool_domain.login.domain == "ipa-sc-staging-123456789012"
    error_message = "The default Cognito login domain must use the staging prefix and AWS account ID."
  }
  assert {
    condition = (
      data.cloudflare_zone.app[0].filter.name == "kzk-maeda.com" &&
      data.cloudflare_zone.app[0].filter.account.id == var.cloudflare_account_id &&
      cloudflare_dns_record.app.zone_id == "00000000000000000000000000000003" &&
      cloudflare_dns_record.app.type == "CNAME" &&
      cloudflare_dns_record.app.name == "ipa.kzk-maeda.com" &&
      cloudflare_dns_record.app.content == "2cd6d620-f089-4f2b-8464-125497a67890.cfargotunnel.com" &&
      cloudflare_dns_record.app.proxied
    )
    error_message = "Bootstrap must create the proxied ipa CNAME in the existing account's kzk-maeda.com zone."
  }
  assert {
    condition = (
      cloudflare_zero_trust_access_application.study.domain == cloudflare_dns_record.app.name &&
      cloudflare_zero_trust_access_application.study.destinations[0].uri == cloudflare_dns_record.app.name &&
      cloudflare_zero_trust_tunnel_cloudflared_config.study.config.ingress[0].hostname == cloudflare_dns_record.app.name &&
      cloudflare_zero_trust_tunnel_cloudflared_config.study.config.ingress[0].origin_request.http_host_header == cloudflare_dns_record.app.name &&
      output.app_url == "https://ipa.kzk-maeda.com" &&
      length(aws_ecs_service.app) == 0
    )
    error_message = "Access and Tunnel must use the same app hostname before the service is started."
  }
}
run "reserved_cognito_prefix" {
  command = plan
  variables {
    name = "ipa-sc-aws-staging"
  }
  expect_failures = [var.name]
}

run "pr_role_trusts_only_the_repository_environment" {
  command = plan
  variables {
    github_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
  }
  assert {
    condition = jsondecode(aws_iam_role.pr[0].assume_role_policy).Statement[0].Condition.StringEquals == {
      "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
      "token.actions.githubusercontent.com:sub" = "repo:kzk-maeda@18380243/ipa-sc-practice@1465586136:environment:aurora-branches"
    }
    error_message = "The branch role must require the exact GitHub subject and STS audience."
  }
}

run "on_demand_scaling" {
  command = plan
  variables {
    serve     = true
    on_demand = true
  }
  assert {
    condition = (
      aws_ecs_service.app[0].desired_count == 0 &&
      aws_appautoscaling_target.study[0].min_capacity == 0 &&
      aws_appautoscaling_target.study[0].max_capacity == 1 &&
      cloudflare_workers_route.wake[0].pattern == "${var.hostname}/*" &&
      aws_sqs_queue.activity[0].fifo_queue &&
      aws_lambda_event_source_mapping.activity[0].batch_size == 1
    )
    error_message = "Authenticated on-demand serving starts at zero and serializes changes to one service."
  }
}

run "s3_tables_source" {
  command = plan
  variables {
    enable_s3_tables_replication = true
  }
  assert {
    condition = (
      aws_rds_cluster.study.engine_version == var.engine_version &&
      aws_rds_cluster_instance.writer.engine_version == var.engine_version
    )
    error_message = "The Aurora cluster and its writer must use the configured engine version."
  }
  assert {
    condition = (
      aws_rds_cluster_parameter_group.s3_tables[0].family == "aurora-postgresql17" &&
      { for p in aws_rds_cluster_parameter_group.s3_tables[0].parameter : p.name => p.value if p.apply_method == "pending-reboot" } == {
        "rds.logical_replication"           = "1", "aurora.enhanced_logical_replication" = "1",
        "aurora.logical_replication_backup" = "0", "aurora.logical_replication_globaldb" = "0"
      }
    )
    error_message = "S3 Tables requires four static Aurora PostgreSQL source settings."
  }
}

run "main_delivery_uses_the_serving_digest" {
  command = plan
  variables {
    enable_main_deploy            = true
    main_deploy_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
  }
  override_data {
    override_during = plan
    target          = data.aws_ecs_service.released[0]
    values          = { task_definition = "arn:aws:ecs:us-east-2:123456789012:task-definition/ipa-sc-staging:12" }
  }
  override_data {
    override_during = plan
    target          = data.aws_ecs_task_definition.released[0]
    values = {
      container_definitions = <<-JSON
        [{"name":"cloudflared","image":"connector"},{"name":"study","image":"registry/study@sha256:1111111111111111111111111111111111111111111111111111111111111111"}]
      JSON
    }
  }
  assert {
    condition = (
      length(aws_iam_role.pr) == 0 && length(aws_iam_openid_connect_provider.deploy) == 0 &&
      local.image == "registry/study@sha256:1111111111111111111111111111111111111111111111111111111111111111" &&
      local.migration_image == local.image &&
      aws_ecs_task_definition.app[0].track_latest && aws_ecs_task_definition.migration[0].track_latest &&
      one(aws_ecs_service.app[0].deployment_circuit_breaker).rollback &&
      jsondecode(aws_iam_role.deploy[0].assume_role_policy).Statement[0].Condition.StringEquals == {
        "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
        "token.actions.githubusercontent.com:sub" = "repo:kzk-maeda@18380243/ipa-sc-practice@1465586136:ref:refs/heads/main"
      }
    )
    error_message = "Delivery must follow the released image and require a main-branch OIDC token."
  }
}

run "web_search_disabled" {
  command = plan
  assert {
    condition     = length(local.bedrock_search_env) == 0 && length(aws_iam_role_policy.bedrock_search) == 0
    error_message = "Search must be opt-in for both the application and its IAM role."
  }
}

run "web_search_with_cached_fetch" {
  command = plan
  variables {
    enable_bedrock_web_search = true
  }
  assert {
    condition = (
      local.bedrock_search_env.BEDROCK_WEB_SEARCH == "true" &&
      jsondecode(aws_iam_role_policy.bedrock_search[0].policy).Statement[0].Resource == "arn:aws:bedrock:us-east-2:123456789012:project/default" &&
      toset(jsondecode(aws_iam_role_policy.bedrock_search[0].policy).Statement[1].Action) == toset([
        "bedrock-websearch:InvokeSearch", "bedrock-websearch:InvokeFetch"
      ]) &&
      jsondecode(aws_iam_role_policy.bedrock_search[0].policy).Statement[1].Condition.StringEquals["aws:RequestedRegion"] == "us-east-2"
    )
    error_message = "Search must use the default project and stay within the AWS index and cache in Ohio."
  }
}

run "review_disabled" {
  command = plan
  assert {
    condition     = length(local.strands_review_env) == 0
    error_message = "Review suggestions must be opt-in."
  }
}

run "review_no_search" {
  command = plan
  variables {
    enable_strands_review = true
  }
  assert {
    condition     = local.strands_review_env.STRANDS_REVIEW == "true" && length(aws_iam_role_policy.bedrock_search) == 0
    error_message = "Personal review must not require web access."
  }
}
