variable "analytics_table_bucket_name" {
  description = "Optional S3 Tables bucket for study analytics in this region."
  type        = string
  default     = null
}

resource "aws_s3tables_table_bucket" "analytics" {
  count = var.analytics_table_bucket_name == null ? 0 : 1
  name  = var.analytics_table_bucket_name
}
