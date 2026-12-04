resource "aws_cognito_user_pool" "learners" {
  name                = var.name
  deletion_protection = "ACTIVE"
  username_attributes = ["email"]
  username_configuration { case_sensitive = false }
  auto_verified_attributes = ["email"]
  admin_create_user_config { allow_admin_create_user_only = false }
  user_attribute_update_settings { attributes_require_verification_before_update = ["email"] }
  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }
}
resource "aws_cognito_user_pool_domain" "login" {
  domain       = "${var.name}-${local.account}"
  user_pool_id = aws_cognito_user_pool.learners.id
}
# Cloudflare Access requests profile in the Cognito authorization redirect.
resource "aws_cognito_user_pool_client" "access" {
  name                                 = "cloudflare-access"
  user_pool_id                         = aws_cognito_user_pool.learners.id
  generate_secret                      = true
  supported_identity_providers         = ["COGNITO"]
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email", "profile"]
  callback_urls                        = ["${local.issuer}/cdn-cgi/access/callback"]
  read_attributes                      = ["email", "email_verified"]
  write_attributes                     = ["email"]
  prevent_user_existence_errors        = "ENABLED"
}
locals {
  cognito_login = "https://${aws_cognito_user_pool_domain.login.domain}.auth.${var.region}.amazoncognito.com"
}
resource "cloudflare_zero_trust_access_identity_provider" "cognito" {
  account_id = var.cloudflare_account_id
  name       = "${var.name}-Cognito"
  type       = "oidc"
  config = {
    client_id        = aws_cognito_user_pool_client.access.id
    client_secret    = aws_cognito_user_pool_client.access.client_secret
    auth_url         = "${local.cognito_login}/oauth2/authorize"
    token_url        = "${local.cognito_login}/oauth2/token"
    certs_url        = "https://${aws_cognito_user_pool.learners.endpoint}/.well-known/jwks.json"
    scopes           = ["openid", "email", "profile"]
    pkce_enabled     = true
    email_claim_name = "email"
  }
}
resource "cloudflare_zero_trust_access_policy" "learners" {
  account_id = var.cloudflare_account_id
  name       = "${var.name}-registered-learners"
  decision   = "allow"
  include    = [for email in var.allowed_emails : { email = { email = email } }]
  require    = [{ login_method = { id = cloudflare_zero_trust_access_identity_provider.cognito.id } }]
}
resource "cloudflare_zero_trust_access_application" "study" {
  account_id                 = var.cloudflare_account_id
  type                       = "self_hosted"
  name                       = var.name
  domain                     = var.hostname
  destinations               = [{ type = "public", uri = var.hostname }]
  allowed_idps               = [cloudflare_zero_trust_access_identity_provider.cognito.id]
  auto_redirect_to_identity  = true
  http_only_cookie_attribute = true
  session_duration           = "8h"
  policies                   = [{ id = cloudflare_zero_trust_access_policy.learners.id, precedence = 1 }]
}
resource "cloudflare_zero_trust_tunnel_cloudflared" "study" {
  account_id = var.cloudflare_account_id
  name       = var.name
  config_src = "cloudflare"
}
resource "cloudflare_zero_trust_tunnel_cloudflared_config" "study" {
  account_id = var.cloudflare_account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.study.id
  config = {
    ingress = [
      {
        hostname = var.hostname, service = "http://127.0.0.1:8080"
        origin_request = {
          http_host_header = var.hostname
          access = {
            required  = true
            team_name = var.access_team_name
            aud_tag   = [cloudflare_zero_trust_access_application.study.aud]
          }
        }
      },
      { service = "http_status:404" }
    ]
  }
}
data "cloudflare_zone" "app" {
  count = var.cloudflare_zone_id == null ? 1 : 0
  filter = {
    name    = var.cloudflare_zone_name
    account = { id = var.cloudflare_account_id }
  }
}
resource "cloudflare_dns_record" "app" {
  zone_id    = var.cloudflare_zone_id == null ? data.cloudflare_zone.app[0].id : var.cloudflare_zone_id
  type       = "CNAME"
  name       = var.hostname
  content    = "${cloudflare_zero_trust_tunnel_cloudflared.study.id}.cfargotunnel.com"
  ttl        = 1
  proxied    = true
  depends_on = [cloudflare_zero_trust_access_application.study, cloudflare_zero_trust_tunnel_cloudflared_config.study]
}
data "cloudflare_zero_trust_tunnel_cloudflared_token" "study" {
  account_id = var.cloudflare_account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.study.id
}
resource "aws_secretsmanager_secret" "tunnel" { name_prefix = "${var.name}-tunnel-" }
resource "aws_secretsmanager_secret_version" "tunnel" {
  secret_id     = aws_secretsmanager_secret.tunnel.id
  secret_string = data.cloudflare_zero_trust_tunnel_cloudflared_token.study.token
}
