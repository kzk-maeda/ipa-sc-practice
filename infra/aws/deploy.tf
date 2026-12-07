# IAM allows one GitHub repository's main ref to release to one application.
# An account can share one GitHub OIDC provider across multiple repositories.
resource "aws_iam_openid_connect_provider" "deploy" {
  count          = var.enable_main_deploy && local.existing_deploy_provider_arn == null ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}
resource "aws_iam_role" "deploy" {
  count = var.enable_main_deploy ? 1 : 0
  name  = "${var.name}-main-deploy"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect    = "Allow", Action = "sts:AssumeRoleWithWebIdentity"
    Principal = { Federated = local.existing_deploy_provider_arn != null ? local.existing_deploy_provider_arn : one(aws_iam_openid_connect_provider.deploy[*].arn) }
    Condition = { StringEquals = {
      "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
      "token.actions.githubusercontent.com:sub" = "repo:${local.github_oidc_repository}:ref:refs/heads/main"
    } }
  }] })
}
locals {
  existing_deploy_provider_arn = var.main_deploy_oidc_provider_arn != null ? var.main_deploy_oidc_provider_arn : var.github_oidc_provider_arn
  deploy_task_family           = "arn:aws:ecs:${var.region}:${local.account}:task-definition/${var.name}"
}
resource "aws_iam_role_policy" "deploy" {
  count = var.enable_main_deploy ? 1 : 0
  role  = aws_iam_role.deploy[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["ecr:GetAuthorizationToken", "ecs:DescribeTaskDefinition"], Resource = "*" },
    {
      Effect = "Allow", Resource = aws_ecr_repository.app.arn,
      Action = ["ecr:DescribeImages", "ecr:BatchCheckLayerAvailability", "ecr:GetDownloadUrlForLayer", "ecr:BatchGetImage",
      "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage"]
    },
    {
      Effect   = "Allow", Action = ["ecs:DescribeServices", "ecs:UpdateService"],
      Resource = aws_ecs_service.app[0].id
    },
    {
      Effect   = "Allow", Action = ["ecs:RegisterTaskDefinition", "ecs:ListTagsForResource"],
      Resource = ["${local.deploy_task_family}:*", "${local.deploy_task_family}-migration:*"]
    },
    {
      Effect    = "Allow", Action = "ecs:TagResource", Resource = ["${local.deploy_task_family}:*", "${local.deploy_task_family}-migration:*"],
      Condition = { StringEquals = { "ecs:CreateAction" = "RegisterTaskDefinition" } }
    },
    {
      Effect    = "Allow", Action = "ecs:RunTask", Resource = "${local.deploy_task_family}-migration:*",
      Condition = { ArnEquals = { "ecs:cluster" = aws_ecs_cluster.app.arn } }
    },
    {
      Effect   = "Allow", Action = "ecs:DescribeTasks",
      Resource = "arn:aws:ecs:${var.region}:${local.account}:task/${aws_ecs_cluster.app.name}/*"
    },
    {
      Effect    = "Allow", Action = "iam:PassRole",
      Resource  = [aws_iam_role.execution.arn, aws_iam_role.migration.arn, aws_iam_role.app.arn],
      Condition = { StringEquals = { "iam:PassedToService" = "ecs-tasks.amazonaws.com" } }
    }
  ] })
}
output "main_deploy_role_arn" { value = one(aws_iam_role.deploy[*].arn) }
