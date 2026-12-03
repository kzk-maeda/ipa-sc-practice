mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["us-east-2a", "us-east-2b"] }
  }
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
}
mock_provider "cloudflare" {}

variables {
  cloudflare_account_id = "00000000000000000000000000000001"
  cloudflare_zone_id    = "00000000000000000000000000000002"
  hostname              = "aws-study.example.net"
  access_team_name      = "example-team"
  engine_version        = "17.7"
  allowed_emails        = ["learner@example.net"]
  cloudflared_image     = "cloudflare/cloudflared@sha256:bf723075c9a1a35e785bdcac0e8420f504e8074cc65784ed03300b8219aafadc"
  image_digest          = "sha256:0000000000000000000000000000000000000000000000000000000000000001"
}
run "private_origin_and_signup" {
  command = plan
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
}
