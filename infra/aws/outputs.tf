# ============================================================
# Outputs - los datos que vas a necesitar despues del apply.
# ============================================================

output "region" {
  value = var.region
}

# --- ECR ---
output "ecr_v1_url" {
  description = "ECR repository URL para V1.0 (push images aqui)"
  value       = aws_ecr_repository.v1.repository_url
}

output "ecr_padron_url" {
  description = "ECR repository URL para padron-api"
  value       = aws_ecr_repository.padron.repository_url
}

# --- RDS (endpoints + nombres, sin passwords) ---
output "rds_mysql_endpoint" {
  description = "Endpoint de RDS MySQL (host:port)"
  value       = aws_db_instance.mysql.endpoint
}

output "rds_mysql_host" {
  value = aws_db_instance.mysql.address
}

output "rds_mysql_db_name" {
  value = var.mysql_db_name
}

output "rds_mysql_username" {
  value = var.mysql_master_username
}

output "rds_postgres_endpoint" {
  description = "Endpoint de RDS PostgreSQL"
  value       = aws_db_instance.postgres.endpoint
}

output "rds_postgres_host" {
  value = aws_db_instance.postgres.address
}

output "rds_postgres_db_name" {
  value = var.postgres_db_name
}

output "rds_postgres_username" {
  value = var.postgres_master_username
}

# --- S3 ---
output "s3_uploads_bucket" {
  description = "S3 bucket name para uploads"
  value       = aws_s3_bucket.uploads.id
}

output "s3_uploads_arn" {
  value = aws_s3_bucket.uploads.arn
}

# --- Secrets Manager ARNs (para referencia) ---
output "v1_secrets_arn" {
  description = "ARN del secret de V1.0 (rotacion via Console)"
  value       = aws_secretsmanager_secret.v1.arn
}

output "padron_secrets_arn" {
  description = "ARN del secret de padron-api"
  value       = aws_secretsmanager_secret.padron.arn
}

# --- App Runner URLs ---
output "apprunner_v1_url" {
  description = "URL .awsapprunner.com de V1.0 (para smoke testing antes de cutover)"
  value       = "https://${aws_apprunner_service.v1.service_url}"
}

output "apprunner_padron_url" {
  description = "URL .awsapprunner.com de padron-api (privada, solo accesible desde V1.0)"
  value       = "https://${aws_apprunner_service.padron.service_url}"
}

# --- Route 53 ---
output "route53_nameservers" {
  description = "Nameservers de la hosted zone - copialos al registrador del dominio"
  value       = var.manage_dns_zone ? aws_route53_zone.main[0].name_servers : null
}

output "domain_name" {
  value = var.domain_name
}

# --- DB passwords (sensitive, no se imprimen por default) ---
output "rds_mysql_password" {
  description = "MySQL master password (generated). Tambien esta en Secrets Manager."
  value       = random_password.mysql_master.result
  sensitive   = true
}

output "rds_postgres_password" {
  description = "Postgres master password (generated)."
  value       = random_password.postgres_master.result
  sensitive   = true
}

# --- Connection info para Fase 3 (data migration) ---
# Usa "terraform output -json migration_info | jq" para extraer
output "migration_info" {
  description = "Info para conectarse y migrar datos desde Railway"
  value = {
    mysql = {
      host     = aws_db_instance.mysql.address
      port     = aws_db_instance.mysql.port
      database = var.mysql_db_name
      username = var.mysql_master_username
      ssl_mode = "REQUIRED"
    }
    postgres = {
      host     = aws_db_instance.postgres.address
      port     = aws_db_instance.postgres.port
      database = var.postgres_db_name
      username = var.postgres_master_username
      ssl_mode = "require"
    }
    s3 = {
      bucket = aws_s3_bucket.uploads.id
      region = var.region
    }
  }
  sensitive = false  # no passwords aqui
}
