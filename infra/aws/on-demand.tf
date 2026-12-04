locals {
  wake_enabled = var.serve && var.on_demand
  wake_zip     = "${path.module}/../../dist/on-demand/controller.zip"
}

resource "aws_appautoscaling_target" "study" {
  count              = var.image_digest == null ? 0 : 1
  service_namespace  = "ecs"
  scalable_dimension = "ecs:service:DesiredCount"
  resource_id        = "service/${aws_ecs_cluster.app.name}/${aws_ecs_service.app[0].name}"
  min_capacity       = var.serve && !var.on_demand ? 1 : 0
  max_capacity       = var.serve ? 1 : 0
}

resource "aws_sqs_queue" "activity" {
  count                       = local.wake_enabled ? 1 : 0
  name                        = "${var.name}-activity.fifo"
  fifo_queue                  = true
  content_based_deduplication = true
  visibility_timeout_seconds  = 120
  message_retention_seconds   = 3600
}

resource "aws_cloudwatch_event_rule" "idle" {
  count               = local.wake_enabled ? 1 : 0
  name                = "${var.name}-idle"
  schedule_expression = "rate(5 minutes)"
}

resource "aws_sqs_queue_policy" "timer" {
  count     = local.wake_enabled ? 1 : 0
  queue_url = aws_sqs_queue.activity[0].url
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow", Principal = { Service = "events.amazonaws.com" }, Action = "sqs:SendMessage"
      Resource  = aws_sqs_queue.activity[0].arn
      Condition = { ArnEquals = { "aws:SourceArn" = aws_cloudwatch_event_rule.idle[0].arn } }
    }]
  })
}

resource "aws_cloudwatch_event_target" "idle" {
  count = local.wake_enabled ? 1 : 0
  rule  = aws_cloudwatch_event_rule.idle[0].name
  arn   = aws_sqs_queue.activity[0].arn
  sqs_target { message_group_id = "service" }
  depends_on = [aws_sqs_queue_policy.timer]
}

resource "aws_iam_role" "wake" {
  count = local.wake_enabled ? 1 : 0
  name  = "${var.name}-wake"
  assume_role_policy = jsonencode({
    Version = "2012-10-17", Statement = [{
      Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole"
    }]
  })
}

resource "aws_cloudwatch_log_group" "wake" {
  count             = local.wake_enabled ? 1 : 0
  name              = "/aws/lambda/${var.name}-wake"
  retention_in_days = 7
}

resource "aws_iam_role_policy" "wake" {
  count = local.wake_enabled ? 1 : 0
  role  = aws_iam_role.wake[0].id
  policy = jsonencode({
    Version = "2012-10-17", Statement = [
      {
        Effect   = "Allow", Action = ["ecs:DescribeServices", "ecs:UpdateService", "ecs:ListTagsForResource", "ecs:TagResource"]
        Resource = aws_ecs_service.app[0].id
      },
      {
        Effect   = "Allow", Action = ["sqs:SendMessage", "sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
        Resource = aws_sqs_queue.activity[0].arn
      },
      {
        Effect   = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.wake[0].arn}:*"
      }
    ]
  })
}

resource "aws_lambda_function" "wake" {
  count            = local.wake_enabled ? 1 : 0
  function_name    = "${var.name}-wake"
  runtime          = "nodejs22.x"
  handler          = "index.handler"
  role             = aws_iam_role.wake[0].arn
  filename         = local.wake_zip
  source_code_hash = filebase64sha256(local.wake_zip)
  timeout          = 15
  environment {
    variables = {
      CLUSTER  = aws_ecs_cluster.app.name, SERVICE = aws_ecs_service.app[0].name
      QUEUE    = aws_sqs_queue.activity[0].url, ISSUER = local.issuer
      AUDIENCE = cloudflare_zero_trust_access_application.study.aud
    }
  }
  depends_on = [aws_iam_role_policy.wake]
}

resource "aws_lambda_event_source_mapping" "activity" {
  count            = local.wake_enabled ? 1 : 0
  event_source_arn = aws_sqs_queue.activity[0].arn
  function_name    = aws_lambda_function.wake[0].arn
  batch_size       = 1
}

# The HTTP endpoint accepts only a signed Access token for this application.
# The idle event is delivered separately through the FIFO event source.
resource "aws_lambda_function_url" "wake" {
  count              = local.wake_enabled ? 1 : 0
  function_name      = aws_lambda_function.wake[0].function_name
  authorization_type = "NONE"
}

resource "cloudflare_workers_script" "wake" {
  count              = local.wake_enabled ? 1 : 0
  account_id         = var.cloudflare_account_id
  script_name        = "${var.name}-wake"
  main_module        = "worker.mjs"
  content_type       = "application/javascript+module"
  content            = file("${path.module}/on-demand/worker.mjs")
  compatibility_date = "2025-10-01"
  bindings = [
    { name = "HOSTNAME", type = "plain_text", text = var.hostname },
    { name = "WAKE_URL", type = "plain_text", text = aws_lambda_function_url.wake[0].function_url },
  ]
}

resource "cloudflare_workers_route" "wake" {
  count   = local.wake_enabled ? 1 : 0
  zone_id = cloudflare_dns_record.app.zone_id
  pattern = "${var.hostname}/*"
  script  = cloudflare_workers_script.wake[0].script_name
}
