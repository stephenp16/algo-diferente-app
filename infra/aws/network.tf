# ============================================================
# Security groups + App Runner VPC Connector
#
# Topologia:
#   App Runner services --[VPC connector con sg_apprunner]--> RDS (sg_rds_*)
#   RDS NO publicamente accesible. Solo App Runner alcanza las DBs.
# ============================================================

resource "aws_security_group" "apprunner" {
  name        = "${local.name_prefix}-apprunner-sg"
  description = "App Runner VPC connector egress to RDS"
  vpc_id      = data.aws_vpc.default.id

  egress {
    description = "Allow all outbound (RDS + Internet for npm/etc.)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${local.name_prefix}-apprunner-sg" }
}

resource "aws_security_group" "rds_mysql" {
  name        = "${local.name_prefix}-rds-mysql-sg"
  description = "Allow MySQL access only from App Runner"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description     = "MySQL from App Runner"
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [aws_security_group.apprunner.id]
  }

  tags = { Name = "${local.name_prefix}-rds-mysql-sg" }
}

resource "aws_security_group" "rds_postgres" {
  name        = "${local.name_prefix}-rds-postgres-sg"
  description = "Allow Postgres access only from App Runner"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description     = "Postgres from App Runner"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.apprunner.id]
  }

  tags = { Name = "${local.name_prefix}-rds-postgres-sg" }
}

# VPC connector que App Runner usa para alcanzar las RDS privadas
resource "aws_apprunner_vpc_connector" "main" {
  vpc_connector_name = "${local.name_prefix}-vpc-connector"
  subnets            = data.aws_subnets.default.ids
  security_groups    = [aws_security_group.apprunner.id]
}
