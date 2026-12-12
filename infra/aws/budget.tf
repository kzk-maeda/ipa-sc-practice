variable "billing_alert" {
  description = "Optional account-wide AWS monthly spending notification in USD. Does not limit service usage."
  type = object({
    amount_usd = number
    email      = string
  })
  default = null
  validation {
    condition = var.billing_alert == null ? true : try(
      var.billing_alert.amount_usd > 0 &&
      can(regex("^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$", var.billing_alert.email)),
      false
    )
    error_message = "Supply a positive monthly USD budget and a notification email address."
  }
}

resource "aws_budgets_budget" "monthly" {
  count        = var.billing_alert == null ? 0 : 1
  name         = "${var.name}-account-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.billing_alert.amount_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "notification" {
    for_each = { ACTUAL = 80, FORECASTED = 100 }
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = notification.key
      subscriber_email_addresses = [var.billing_alert.email]
    }
  }
}
