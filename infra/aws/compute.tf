resource "aws_ecr_repository" "app" {
  name                 = var.name
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
}
resource "aws_ecs_cluster" "app" { name = var.name }
resource "aws_cloudwatch_log_group" "app" {
  name              = "/ecs/${var.name}"
  retention_in_days = 30
}
locals {
  tasks_trust = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
  logs = {
    logDriver = "awslogs"
    options = {
      awslogs-region        = var.region
      awslogs-group         = aws_cloudwatch_log_group.app.name
      awslogs-stream-prefix = "study"
    }
  }
  db_env = {
    AWS_REGION = var.region
    PGHOST     = aws_rds_cluster.study.endpoint
    PGDATABASE = aws_rds_cluster.study.database_name
  }
}
resource "aws_iam_role" "execution" {
  name               = "${var.name}-execution"
  assume_role_policy = local.tasks_trust
}
resource "aws_iam_role_policy_attachment" "pull" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}
resource "aws_iam_role_policy" "tunnel" {
  role = aws_iam_role.execution.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Action = "secretsmanager:GetSecretValue", Resource = aws_secretsmanager_secret.tunnel.arn
  }] })
}
resource "aws_iam_role" "app" {
  name               = "${var.name}-app"
  assume_role_policy = local.tasks_trust
}
resource "aws_iam_role_policy" "app" {
  role = aws_iam_role.app.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    {
      Effect   = "Allow", Action = "rds-db:connect",
      Resource = "arn:aws:rds-db:${var.region}:${local.account}:dbuser:${aws_rds_cluster.study.cluster_resource_id}/study_app"
    },
    {
      Effect = "Allow", Action = ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      Resource = [
        "arn:aws:bedrock:${var.region}:${local.account}:inference-profile/us.amazon.ergo-1.0",
        "arn:aws:bedrock:us-*::foundation-model/amazon.ergo-1.0"
      ]
    }
  ] })
}
resource "aws_iam_role" "migration" {
  name               = "${var.name}-migration"
  assume_role_policy = local.tasks_trust
}
resource "aws_iam_role_policy" "migration" {
  role = aws_iam_role.migration.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect   = "Allow", Action = "secretsmanager:GetSecretValue",
    Resource = aws_rds_cluster.study.master_user_secret[0].secret_arn
  }] })
}
# In delivery mode the active service is the source of the released image.
# Read by name so the service can still depend on the Terraform task definition.
data "aws_ecs_service" "released" {
  count        = var.enable_main_deploy ? 1 : 0
  cluster_arn  = "arn:aws:ecs:${var.region}:${local.account}:cluster/${var.name}"
  service_name = var.name
}
data "aws_ecs_task_definition" "released" {
  count           = var.enable_main_deploy ? 1 : 0
  task_definition = data.aws_ecs_service.released[0].task_definition
}
locals {
  migration_digest = var.migration_image_digest == null ? var.image_digest : var.migration_image_digest
  image = var.enable_main_deploy ? one([
    for container in jsondecode(data.aws_ecs_task_definition.released[0].container_definitions) :
    container.image if container.name == "study"
  ]) : (var.image_digest == null ? null : "${aws_ecr_repository.app.repository_url}@${var.image_digest}")
  migration_image = var.enable_main_deploy ? local.image : (local.migration_digest == null ? null : "${aws_ecr_repository.app.repository_url}@${local.migration_digest}")
}
resource "aws_ecs_task_definition" "migration" {
  count                    = local.migration_digest == null ? 0 : 1
  family                   = "${var.name}-migration"
  requires_compatibilities = ["FARGATE"]
  track_latest             = var.enable_main_deploy
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.migration.arn
  container_definitions = jsonencode([{
    name    = "migration", image = local.migration_image, essential = true, logConfiguration = local.logs
    command = ["node", "dist/migrate.mjs"]
    environment = [for k, v in merge(local.db_env, {
      DB_ADMIN_SECRET_ARN = aws_rds_cluster.study.master_user_secret[0].secret_arn
    }) : { name = k, value = v }]
  }])
}
resource "aws_ecs_task_definition" "app" {
  count                    = var.image_digest == null ? 0 : 1
  family                   = var.name
  requires_compatibilities = ["FARGATE"]
  track_latest             = var.enable_main_deploy
  network_mode             = "awsvpc"
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.app.arn
  container_definitions = jsonencode([
    {
      name = "study", image = local.image, essential = true, logConfiguration = local.logs
      environment = [for k, v in merge(local.db_env, {
        APP_HOSTNAME = var.hostname, CF_ACCESS_ISSUER = local.issuer, CF_ACCESS_AUD = cloudflare_zero_trust_access_application.study.aud
      }, var.on_demand ? { PRUNE_ON_START = "true" } : {}, local.bedrock_fallback_env, local.bedrock_search_env, local.strands_review_env) : { name = k, value = v }]
    },
    {
      name    = "cloudflared", image = var.cloudflared_image, essential = true, logConfiguration = local.logs
      command = ["tunnel", "--no-autoupdate", "run"]
      secrets = [{ name = "TUNNEL_TOKEN", valueFrom = aws_secretsmanager_secret.tunnel.arn }]
    }
  ])
}
resource "aws_ecs_service" "app" {
  count           = var.image_digest == null ? 0 : 1
  name            = var.name
  cluster         = aws_ecs_cluster.app.id
  task_definition = aws_ecs_task_definition.app[0].arn
  desired_count   = var.serve && !var.on_demand ? 1 : 0
  launch_type     = "FARGATE"
  dynamic "deployment_circuit_breaker" {
    for_each = var.enable_main_deploy ? [1] : []
    content {
      enable   = true
      rollback = true
    }
  }
  network_configuration {
    subnets          = aws_subnet.tasks[*].id
    security_groups  = [aws_security_group.tasks.id]
    assign_public_ip = true
  }
  # Runtime activity owns these two values. Scaling bounds enforce manual
  # stop and always-on mode when serve or on_demand changes.
  lifecycle {
    ignore_changes = [desired_count, tags["StudyLastActivity"]]
  }
  depends_on = [aws_secretsmanager_secret_version.tunnel, aws_iam_role_policy.tunnel, aws_iam_role_policy.bedrock_fallback, aws_rds_cluster_instance.writer, cloudflare_dns_record.app]
}
output "repository_url" { value = aws_ecr_repository.app.repository_url }
output "ecs_cluster" { value = aws_ecs_cluster.app.name }
output "migration_task" { value = one(aws_ecs_task_definition.migration[*].arn) }
output "task_network" {
  value = { awsvpcConfiguration = { subnets = aws_subnet.tasks[*].id, securityGroups = [aws_security_group.tasks.id], assignPublicIp = "ENABLED" } }
}
output "app_url" { value = "https://${var.hostname}" }
output "db_cluster" { value = aws_rds_cluster.study.cluster_identifier }
