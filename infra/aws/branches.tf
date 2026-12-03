resource "aws_iam_role" "pr" {
  count = var.github_oidc_provider_arn == null ? 0 : 1
  name  = "${var.name}-pr-branches"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Principal = { Federated = var.github_oidc_provider_arn }, Action = "sts:AssumeRoleWithWebIdentity",
    Condition = { StringEquals = {
      "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub" = "repo:${var.github_repository}:environment:aurora-branches"
    } }
  }] })
}
resource "aws_iam_role_policy" "pr" {
  count = var.github_oidc_provider_arn == null ? 0 : 1
  role  = aws_iam_role.pr[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Action = ["rds:CreateBranch", "rds:DeleteBranch", "rds:DescribeBranches"], Resource = [aws_rds_cluster.study.arn, "arn:aws:rds:${var.region}:${local.account}:branch:${aws_rds_cluster.study.cluster_resource_id}/*"]
  }] })
}
output "pr_role_arn" { value = one(aws_iam_role.pr[*].arn) }
