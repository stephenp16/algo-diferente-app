locals {
  name_prefix = "${var.project_prefix}-${var.environment}"

  common_tags = {
    Project     = "algo-diferente"
    Environment = var.environment
  }
}

# Default VPC + subnets - usadas para RDS y App Runner VPC connector
data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}
