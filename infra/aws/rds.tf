# ============================================================
# RDS MySQL (V1.0 backend DB) y RDS PostgreSQL (padron-api DB).
# Single-AZ db.t4g.micro para minimizar costo inicial. Para HA, cambiar
# multi_az = true (duplica costo) y considerar gp3 con IOPS provisionado.
# ============================================================

resource "random_password" "mysql_master" {
  length  = 32
  special = false # algunos chars complican el connection string
}

resource "random_password" "postgres_master" {
  length  = 32
  special = false
}

# --- Subnet groups (en default VPC) ---
resource "aws_db_subnet_group" "mysql" {
  name       = "${local.name_prefix}-mysql-subnets"
  subnet_ids = data.aws_subnets.default.ids
  tags       = { Name = "${local.name_prefix}-mysql-subnets" }
}

resource "aws_db_subnet_group" "postgres" {
  name       = "${local.name_prefix}-postgres-subnets"
  subnet_ids = data.aws_subnets.default.ids
  tags       = { Name = "${local.name_prefix}-postgres-subnets" }
}

# --- MySQL ---
resource "aws_db_instance" "mysql" {
  identifier             = "${local.name_prefix}-mysql"
  engine                 = "mysql"
  engine_version         = var.mysql_engine_version
  instance_class         = var.mysql_instance_class
  allocated_storage      = var.mysql_allocated_storage_gb
  max_allocated_storage  = var.mysql_allocated_storage_gb * 5  # autoscale hasta 5x
  storage_type           = "gp3"
  storage_encrypted      = true

  db_name                = var.mysql_db_name
  username               = var.mysql_master_username
  password               = random_password.mysql_master.result
  port                   = 3306

  db_subnet_group_name   = aws_db_subnet_group.mysql.name
  vpc_security_group_ids = [aws_security_group.rds_mysql.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = 7
  backup_window           = "03:00-04:00"  # UTC
  maintenance_window      = "sun:04:00-sun:05:00"
  copy_tags_to_snapshot   = true
  deletion_protection     = true
  skip_final_snapshot     = false
  final_snapshot_identifier = "${local.name_prefix}-mysql-final-${formatdate("YYYYMMDD-hhmm", timestamp())}"

  performance_insights_enabled = true
  performance_insights_retention_period = 7  # free tier

  tags = { Name = "${local.name_prefix}-mysql" }

  lifecycle {
    ignore_changes = [final_snapshot_identifier]  # solo el ultimo importa
  }
}

# --- PostgreSQL ---
resource "aws_db_instance" "postgres" {
  identifier             = "${local.name_prefix}-postgres"
  engine                 = "postgres"
  engine_version         = var.postgres_engine_version
  instance_class         = var.postgres_instance_class
  allocated_storage      = var.postgres_allocated_storage_gb
  max_allocated_storage  = var.postgres_allocated_storage_gb * 5
  storage_type           = "gp3"
  storage_encrypted      = true

  db_name                = var.postgres_db_name
  username               = var.postgres_master_username
  password               = random_password.postgres_master.result
  port                   = 5432

  db_subnet_group_name   = aws_db_subnet_group.postgres.name
  vpc_security_group_ids = [aws_security_group.rds_postgres.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = 7
  backup_window           = "03:00-04:00"
  maintenance_window      = "sun:04:00-sun:05:00"
  copy_tags_to_snapshot   = true
  deletion_protection     = true
  skip_final_snapshot     = false
  final_snapshot_identifier = "${local.name_prefix}-postgres-final-${formatdate("YYYYMMDD-hhmm", timestamp())}"

  performance_insights_enabled = true
  performance_insights_retention_period = 7

  tags = { Name = "${local.name_prefix}-postgres" }

  lifecycle {
    ignore_changes = [final_snapshot_identifier]
  }
}
