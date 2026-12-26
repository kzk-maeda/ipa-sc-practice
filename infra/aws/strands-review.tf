variable "enable_strands_review" {
  description = "Allow learners to request personal review suggestions with Strands and Ergo."
  type        = bool
  default     = false
}

locals {
  strands_review_env = var.enable_strands_review ? { STRANDS_REVIEW = "true" } : {}
}
