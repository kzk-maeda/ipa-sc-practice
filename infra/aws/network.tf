data "aws_availability_zones" "available" { state = "available" }
data "aws_caller_identity" "current" {}
locals {
  azs     = slice(sort(data.aws_availability_zones.available.names), 0, 2)
  issuer  = "https://${var.access_team_name}.cloudflareaccess.com"
  account = data.aws_caller_identity.current.account_id
}
resource "aws_vpc" "study" {
  cidr_block           = "10.64.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = var.name }
}
resource "aws_subnet" "tasks" {
  count             = 2
  vpc_id            = aws_vpc.study.id
  availability_zone = local.azs[count.index]
  cidr_block        = cidrsubnet(aws_vpc.study.cidr_block, 8, count.index)
}
resource "aws_subnet" "db" {
  count             = 2
  vpc_id            = aws_vpc.study.id
  availability_zone = local.azs[count.index]
  cidr_block        = cidrsubnet(aws_vpc.study.cidr_block, 8, 10 + count.index)
}
resource "aws_internet_gateway" "outbound" { vpc_id = aws_vpc.study.id }
resource "aws_route_table" "tasks" {
  vpc_id = aws_vpc.study.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.outbound.id
  }
}
resource "aws_route_table_association" "tasks" {
  count          = 2
  subnet_id      = aws_subnet.tasks[count.index].id
  route_table_id = aws_route_table.tasks.id
}
resource "aws_security_group" "tasks" {
  ingress     = []
  name_prefix = "${var.name}-tasks-"
  vpc_id      = aws_vpc.study.id
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_security_group" "db" {
  name_prefix = "${var.name}-db-"
  vpc_id      = aws_vpc.study.id
  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.tasks.id]
  }
}
resource "aws_db_subnet_group" "db" {
  name       = var.name
  subnet_ids = aws_subnet.db[*].id
}
resource "aws_rds_cluster_parameter_group" "s3_tables" {
  count       = var.enable_s3_tables_replication ? 1 : 0
  name_prefix = "${var.name}-s3-tables-"
  family      = "aurora-postgresql17"
  description = "Aurora PostgreSQL source settings for S3 Tables"

  dynamic "parameter" {
    for_each = {
      "rds.logical_replication"             = "1"
      "aurora.enhanced_logical_replication" = "1"
      "aurora.logical_replication_backup"   = "0"
      "aurora.logical_replication_globaldb" = "0"
    }
    content {
      name         = parameter.key
      value        = parameter.value
      apply_method = "pending-reboot"
    }
  }
  lifecycle { create_before_destroy = true }
}
resource "aws_rds_cluster" "study" {
  cluster_identifier                  = var.name
  engine                              = "aurora-postgresql"
  engine_version                      = var.engine_version
  database_name                       = "practice"
  master_username                     = "study_admin"
  manage_master_user_password         = true
  iam_database_authentication_enabled = true
  storage_encrypted                   = true
  db_subnet_group_name                = aws_db_subnet_group.db.name
  db_cluster_parameter_group_name     = var.enable_s3_tables_replication ? aws_rds_cluster_parameter_group.s3_tables[0].name : "default.aurora-postgresql17"
  vpc_security_group_ids              = [aws_security_group.db.id]
  backup_retention_period             = 7
  deletion_protection                 = true
  final_snapshot_identifier           = "${var.name}-final"
  serverlessv2_scaling_configuration {
    min_capacity             = 0
    max_capacity             = 1
    seconds_until_auto_pause = 900
  }
}
resource "aws_rds_cluster_instance" "writer" {
  identifier          = "${var.name}-writer"
  cluster_identifier  = aws_rds_cluster.study.id
  instance_class      = "db.serverless"
  engine              = aws_rds_cluster.study.engine
  engine_version      = aws_rds_cluster.study.engine_version
  publicly_accessible = false
}
