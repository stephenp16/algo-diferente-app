# ============================================================
# Secrets Manager: secrets agrupados por servicio (un secret por
# servicio con JSON adentro, asi se inyecta como una sola env var
# que la app parsea, o se referencia campo por campo desde App Runner).
#
# Para simplificar el deploy inicial, App Runner inyecta cada campo
# como una env var separada via "value_from" del secret ARN + ":json-key".
# ============================================================

# --- V1.0 secrets ---
resource "aws_secretsmanager_secret" "v1" {
  name                    = "${local.name_prefix}/v1"
  description             = "Secrets para V1.0 backend (DB, JWT, Anthropic, etc.)"
  recovery_window_in_days = 7  # 0 = delete immediately; 7 = soft delete
}

resource "aws_secretsmanager_secret_version" "v1" {
  secret_id = aws_secretsmanager_secret.v1.id
  secret_string = jsonencode({
    DB_HOST              = aws_db_instance.mysql.address
    DB_PORT              = tostring(aws_db_instance.mysql.port)
    DB_NAME              = var.mysql_db_name
    DB_USER              = var.mysql_master_username
    DB_PASSWORD          = random_password.mysql_master.result

    JWT_SECRET           = var.jwt_secret
    JWT_REFRESH_SECRET   = var.jwt_refresh_secret

    ANTHROPIC_API_KEY    = var.anthropic_api_key
    GOOGLE_MAPS_API_KEY  = var.google_maps_api_key

    PADRON_API_URL       = "https://placeholder-padron-api.invalid"  # se actualiza post-deploy
    PADRON_API_KEY       = var.padron_consumer_id
    PADRON_API_SECRET    = "placeholder-replace-after-first-deploy"

    SMTP_HOST            = var.smtp_host
    SMTP_PORT            = var.smtp_port
    SMTP_USER            = var.smtp_user
    SMTP_PASSWORD        = var.smtp_password
    SMTP_FROM            = var.smtp_from

    TWILIO_ACCOUNT_SID   = var.twilio_account_sid
    TWILIO_AUTH_TOKEN    = var.twilio_auth_token
    TWILIO_PHONE_NUMBER  = var.twilio_phone_number
  })

  lifecycle {
    ignore_changes = [secret_string]  # despues del primer apply, se rota a mano via Console
  }
}

# --- padron-api secrets ---
resource "aws_secretsmanager_secret" "padron" {
  name                    = "${local.name_prefix}/padron-api"
  description             = "Secrets para padron-api (DB, HMAC pepper, master secret)"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "padron" {
  secret_id = aws_secretsmanager_secret.padron.id
  secret_string = jsonencode({
    PADRON_DB_HOST       = aws_db_instance.postgres.address
    PADRON_DB_PORT       = tostring(aws_db_instance.postgres.port)
    PADRON_DB_NAME       = var.postgres_db_name
    PADRON_DB_USER       = var.postgres_master_username
    PADRON_DB_PASSWORD   = random_password.postgres_master.result

    AUDIT_CEDULA_PEPPER  = var.audit_cedula_pepper
    PADRON_MASTER_SECRET = var.padron_master_secret
    PADRON_AUTOSEED_ID   = var.padron_consumer_id
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}
