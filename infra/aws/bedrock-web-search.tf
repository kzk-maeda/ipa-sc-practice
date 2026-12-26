variable "enable_bedrock_web_search" {
  description = "Allow the post-answer chat to use Bedrock Web Search and cached pages in Ohio."
  type        = bool
  default     = false
}

locals {
  bedrock_search_env = var.enable_bedrock_web_search ? { BEDROCK_WEB_SEARCH = "true" } : {}
}

resource "aws_iam_role_policy" "bedrock_search" {
  count = var.enable_bedrock_web_search ? 1 : 0
  role  = aws_iam_role.app.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    {
      Effect   = "Allow"
      Action   = "bedrock:InvokeModel"
      Resource = "arn:aws:bedrock:${var.region}:${local.account}:project/default"
    },
    {
      Effect    = "Allow"
      Action    = ["bedrock-websearch:InvokeSearch", "bedrock-websearch:InvokeFetch"]
      Resource  = "*"
      Condition = { StringEquals = { "aws:RequestedRegion" = var.region } }
    }
  ] })
}
