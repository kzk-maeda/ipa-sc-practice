variable "bedrock_fallback" {
  description = "Optional US Amazon Nova inference profile and its USD rates per million tokens."
  type = object({
    model                       = string
    max_output_tokens           = optional(number, 2048)
    input_usd_per_million       = number
    output_usd_per_million      = number
    cache_read_usd_per_million  = number
    cache_write_usd_per_million = number
  })
  default = null
  validation {
    condition = var.bedrock_fallback == null ? true : try(
      can(regex("^us[.]amazon[.]nova-[a-z0-9-]+:[0-9]+$", var.bedrock_fallback.model)) &&
      var.bedrock_fallback.max_output_tokens >= 1 && var.bedrock_fallback.max_output_tokens <= 8192 &&
      floor(var.bedrock_fallback.max_output_tokens) == var.bedrock_fallback.max_output_tokens &&
      var.bedrock_fallback.input_usd_per_million > 0 &&
      var.bedrock_fallback.output_usd_per_million > 0 &&
      var.bedrock_fallback.cache_read_usd_per_million > 0 &&
      var.bedrock_fallback.cache_write_usd_per_million > 0,
      false
    )
    error_message = "Use a versioned us.amazon.nova-* profile, a token limit of 1 to 8192 and positive USD rates."
  }
}

locals {
  bedrock_fallback_env = var.bedrock_fallback == null ? {} : {
    BEDROCK_FALLBACK = jsonencode({
      model           = var.bedrock_fallback.model
      maxOutputTokens = var.bedrock_fallback.max_output_tokens
      inputRate       = var.bedrock_fallback.input_usd_per_million
      outputRate      = var.bedrock_fallback.output_usd_per_million
      cacheReadRate   = var.bedrock_fallback.cache_read_usd_per_million
      cacheWriteRate  = var.bedrock_fallback.cache_write_usd_per_million
    })
  }
}

resource "aws_iam_role_policy" "bedrock_fallback" {
  count = var.bedrock_fallback == null ? 0 : 1
  role  = aws_iam_role.app.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Action = "bedrock:InvokeModelWithResponseStream",
    Resource = [
      "arn:aws:bedrock:${var.region}:${local.account}:inference-profile/${var.bedrock_fallback.model}",
      "arn:aws:bedrock:us-*::foundation-model/${trimprefix(var.bedrock_fallback.model, "us.")}"
    ]
  }] })
}
