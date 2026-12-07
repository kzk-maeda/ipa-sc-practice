variable "region" {
  type    = string
  default = "us-east-2"
  validation {
    condition     = var.region == "us-east-2"
    error_message = "This stack targets the Ohio Aurora branching preview and US Ergo profile."
  }
}
variable "name" {
  type    = string
  default = "ipa-sc-staging"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,26}[a-z0-9]$", var.name))
    error_message = "Use a unique lowercase resource prefix of 4–28 characters."
  }
  validation {
    condition     = !can(regex("aws|amazon|cognito", var.name))
    error_message = "The Cognito login domain prefix cannot contain aws, amazon, or cognito."
  }
}
variable "engine_version" {
  type        = string
  description = "An available Aurora PostgreSQL 17 minor release with Serverless v2 support in Ohio."
  validation {
    condition     = can(regex("^17\\.[0-9]+(\\.[0-9]+)?$", var.engine_version))
    error_message = "Specify the full Aurora PostgreSQL 17 engine version."
  }
}
variable "cloudflare_account_id" { type = string }
variable "enable_s3_tables_replication" {
  description = "Enable the Aurora PostgreSQL 17 source parameters required for S3 Tables. The writer cannot auto-pause while logical replication is enabled."
  type        = bool
  default     = false
}
variable "cloudflare_zone_name" {
  type        = string
  default     = "kzk-maeda.com"
  description = "Existing DNS zone to look up in the Cloudflare account when no zone ID is supplied."
}
variable "cloudflare_zone_id" {
  type        = string
  default     = null
  description = "Optional explicit zone ID to use instead of looking up the zone by name."
}
variable "access_team_name" {
  type = string
  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]*$", var.access_team_name))
    error_message = "Supply the Zero Trust team subdomain label."
  }
}
variable "hostname" {
  type    = string
  default = "ipa.kzk-maeda.com"
  validation {
    condition     = can(regex("^([a-z0-9][a-z0-9-]*\\.)+[a-z]{2,}$", var.hostname))
    error_message = "Supply one lowercase DNS hostname."
  }
}
variable "allowed_emails" {
  type      = set(string)
  sensitive = true
  validation {
    condition     = length(var.allowed_emails) > 0 && alltrue([for email in var.allowed_emails : can(regex("^[^@*[:space:]]+@[^@*[:space:]]+\\.[^@*[:space:]]+$", email))])
    error_message = "An explicit, nonempty email allowlist is required."
  }
}
variable "image_digest" {
  description = "ECR image digest after pushing the app. Leave null to bootstrap."
  type        = string
  default     = null
  validation {
    condition     = var.image_digest == null ? true : can(regex("^sha256:[0-9a-f]{64}$", var.image_digest))
    error_message = "Use an immutable ECR digest."
  }
}
variable "migration_image_digest" {
  description = "Optional migration image to stage before rolling out an app upgrade."
  type        = string
  default     = null
  validation {
    condition     = var.migration_image_digest == null ? true : can(regex("^sha256:[0-9a-f]{64}$", var.migration_image_digest))
    error_message = "Use an immutable migration image digest."
  }
}
variable "serve" {
  description = "Start the app after its database migration task succeeds."
  type        = bool
  default     = false
  validation {
    condition     = !var.serve || var.image_digest != null
    error_message = "Supply an image digest before starting the service."
  }
}
variable "cloudflared_image" {
  type        = string
  description = "Pinned official cloudflare/cloudflared image including sha256 digest."
  validation {
    condition     = can(regex("^cloudflare/cloudflared@sha256:[0-9a-f]{64}$", var.cloudflared_image))
    error_message = "Pin the official tunnel connector by digest."
  }
}
variable "github_oidc_provider_arn" {
  description = "Existing GitHub Actions OIDC provider for PR branch automation and optional main deployments."
  type        = string
  default     = null
}
variable "github_repository" {
  description = "Repository part of GitHub's OIDC sub_claim_prefix (after repo:), including immutable IDs when issued."
  type        = string
  default     = "kzk-maeda/ipa-sc-practice"
}

variable "on_demand" {
  description = "Wake the serving ECS service on authenticated access and stop it after an idle hour."
  type        = bool
  default     = false
}

variable "enable_main_deploy" {
  description = "Allow main to release new images to the existing, bootstrapped ECS service."
  type        = bool
  default     = false
  validation {
    condition     = !var.enable_main_deploy || var.image_digest != null
    error_message = "Bootstrap the service with an image before enabling main deployments."
  }
}

variable "main_deploy_oidc_provider_arn" {
  description = "Existing GitHub OIDC provider for main deployments only. Defaults to the PR provider when configured."
  type        = string
  default     = null
}
