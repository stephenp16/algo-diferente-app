# ============================================================
# App Runner services - V1.0 + padron-api desde ECR.
#
# Por que ECR y no GitHub-source: nuestros Dockerfiles necesitan el monorepo
# root como build context (para acceder a packages/padron-sdk como workspace
# dep). App Runner desde GitHub no expone esto correctamente; ECR si.
#
# Flujo de deploy: GitHub Actions (.github/workflows/deploy-aws.yml) hace
# `docker build -f V1.0/Dockerfile .` y push a ECR. App Runner detecta el
# nuevo :latest y redeploys automaticamente.
#
# IMPORTANTE - bootstrapping: el primer `terraform apply` va a fallar porque
# App Runner exige que la imagen exista en ECR. Workflow:
#   1. terraform apply -target=aws_ecr_repository.v1 -target=aws_ecr_repository.padron
#   2. Build + push imagenes manualmente (o trigger GitHub Actions) - ver README.
#   3. terraform apply (completa el resto)
# ============================================================

locals {
  # Tag de la imagen que App Runner sigue. ":latest" para que tracking sea
  # automatico; en prod, considerar un tag inmutable y usar deployments
  # manuales con `aws apprunner start-deployment`.
  image_tag = "latest"
}

# ============================================================
# Autoscaling configs
# ============================================================
resource "aws_apprunner_auto_scaling_configuration_version" "v1" {
  auto_scaling_configuration_name = "${local.name_prefix}-v1-autoscale"
  min_size                        = var.v1_min_size
  max_size                        = var.v1_max_size
  max_concurrency                 = 100
}

resource "aws_apprunner_auto_scaling_configuration_version" "padron" {
  auto_scaling_configuration_name = "${local.name_prefix}-padron-autoscale"
  min_size                        = var.padron_min_size
  max_size                        = var.padron_max_size
  max_concurrency                 = 100
}

# ============================================================
# V1.0 backend
# ============================================================
resource "aws_apprunner_service" "v1" {
  service_name = "${local.name_prefix}-v1"

  source_configuration {
    authentication_configuration {
      access_role_arn = aws_iam_role.apprunner_access.arn
    }

    auto_deployments_enabled = true

    image_repository {
      image_identifier      = "${aws_ecr_repository.v1.repository_url}:${local.image_tag}"
      image_repository_type = "ECR"

      image_configuration {
        port = "3000"
        runtime_environment_variables = {
          NODE_ENV                      = "production"
          PORT                          = "3000"
          APP_URL                       = "https://${var.domain_name}"
          APP_NAME                      = "Algo Diferente"
          AWS_S3_BUCKET                 = aws_s3_bucket.uploads.id
          AWS_S3_REGION                 = var.region
          S3_SIGNED_URL_TTL_SEC         = "3600"
          CORS_EXTRA_ORIGINS            = "https://${var.domain_name},https://www.${var.domain_name}"
          JWT_EXPIRATION                = "24h"
          JWT_REFRESH_EXPIRATION        = "7d"
          KYC_PROVIDER                  = "none"
          CHATBOT_CODE_ANALYSIS_ENABLED = "true"
        }
        runtime_environment_secrets = {
          DB_HOST             = "${aws_secretsmanager_secret.v1.arn}:DB_HOST::"
          DB_PORT             = "${aws_secretsmanager_secret.v1.arn}:DB_PORT::"
          DB_NAME             = "${aws_secretsmanager_secret.v1.arn}:DB_NAME::"
          DB_USER             = "${aws_secretsmanager_secret.v1.arn}:DB_USER::"
          DB_PASSWORD         = "${aws_secretsmanager_secret.v1.arn}:DB_PASSWORD::"
          JWT_SECRET          = "${aws_secretsmanager_secret.v1.arn}:JWT_SECRET::"
          JWT_REFRESH_SECRET  = "${aws_secretsmanager_secret.v1.arn}:JWT_REFRESH_SECRET::"
          ANTHROPIC_API_KEY   = "${aws_secretsmanager_secret.v1.arn}:ANTHROPIC_API_KEY::"
          GOOGLE_MAPS_API_KEY = "${aws_secretsmanager_secret.v1.arn}:GOOGLE_MAPS_API_KEY::"
          PADRON_API_URL      = "${aws_secretsmanager_secret.v1.arn}:PADRON_API_URL::"
          PADRON_API_KEY      = "${aws_secretsmanager_secret.v1.arn}:PADRON_API_KEY::"
          PADRON_API_SECRET   = "${aws_secretsmanager_secret.v1.arn}:PADRON_API_SECRET::"
          SMTP_HOST           = "${aws_secretsmanager_secret.v1.arn}:SMTP_HOST::"
          SMTP_PORT           = "${aws_secretsmanager_secret.v1.arn}:SMTP_PORT::"
          SMTP_USER           = "${aws_secretsmanager_secret.v1.arn}:SMTP_USER::"
          SMTP_PASSWORD       = "${aws_secretsmanager_secret.v1.arn}:SMTP_PASSWORD::"
          SMTP_FROM           = "${aws_secretsmanager_secret.v1.arn}:SMTP_FROM::"
          TWILIO_ACCOUNT_SID  = "${aws_secretsmanager_secret.v1.arn}:TWILIO_ACCOUNT_SID::"
          TWILIO_AUTH_TOKEN   = "${aws_secretsmanager_secret.v1.arn}:TWILIO_AUTH_TOKEN::"
          TWILIO_PHONE_NUMBER = "${aws_secretsmanager_secret.v1.arn}:TWILIO_PHONE_NUMBER::"
        }
      }
    }
  }

  instance_configuration {
    cpu               = var.v1_cpu
    memory            = var.v1_memory
    instance_role_arn = aws_iam_role.apprunner_instance_v1.arn
  }

  auto_scaling_configuration_arn = aws_apprunner_auto_scaling_configuration_version.v1.arn

  network_configuration {
    egress_configuration {
      egress_type       = "VPC"
      vpc_connector_arn = aws_apprunner_vpc_connector.main.arn
    }
  }

  health_check_configuration {
    protocol            = "HTTP"
    path                = "/healthz"
    interval            = 10
    timeout             = 5
    healthy_threshold   = 1
    unhealthy_threshold = 5
  }

  tags = { Name = "${local.name_prefix}-v1" }

  depends_on = [
    aws_db_instance.mysql,
    aws_secretsmanager_secret_version.v1
  ]
}

# ============================================================
# padron-api
# ============================================================
resource "aws_apprunner_service" "padron" {
  service_name = "${local.name_prefix}-padron"

  source_configuration {
    authentication_configuration {
      access_role_arn = aws_iam_role.apprunner_access.arn
    }

    auto_deployments_enabled = true

    image_repository {
      image_identifier      = "${aws_ecr_repository.padron.repository_url}:${local.image_tag}"
      image_repository_type = "ECR"

      image_configuration {
        port = "4000"
        runtime_environment_variables = {
          NODE_ENV                     = "production"
          PORT                         = "4000"
          CORS_ALLOWED_ORIGINS         = "https://${var.domain_name},https://www.${var.domain_name}"
          HMAC_TIMESTAMP_TOLERANCE_SEC = "300"
          HMAC_NONCE_TTL_SEC           = "600"
          DEFAULT_RATE_LIMIT_PER_MIN   = "120"
          LOG_LEVEL                    = "info"
        }
        runtime_environment_secrets = {
          PADRON_DB_HOST       = "${aws_secretsmanager_secret.padron.arn}:PADRON_DB_HOST::"
          PADRON_DB_PORT       = "${aws_secretsmanager_secret.padron.arn}:PADRON_DB_PORT::"
          PADRON_DB_NAME       = "${aws_secretsmanager_secret.padron.arn}:PADRON_DB_NAME::"
          PADRON_DB_USER       = "${aws_secretsmanager_secret.padron.arn}:PADRON_DB_USER::"
          PADRON_DB_PASSWORD   = "${aws_secretsmanager_secret.padron.arn}:PADRON_DB_PASSWORD::"
          AUDIT_CEDULA_PEPPER  = "${aws_secretsmanager_secret.padron.arn}:AUDIT_CEDULA_PEPPER::"
          PADRON_MASTER_SECRET = "${aws_secretsmanager_secret.padron.arn}:PADRON_MASTER_SECRET::"
          PADRON_AUTOSEED_ID   = "${aws_secretsmanager_secret.padron.arn}:PADRON_AUTOSEED_ID::"
        }
      }
    }
  }

  instance_configuration {
    cpu               = var.padron_cpu
    memory            = var.padron_memory
    instance_role_arn = aws_iam_role.apprunner_instance_padron.arn
  }

  auto_scaling_configuration_arn = aws_apprunner_auto_scaling_configuration_version.padron.arn

  network_configuration {
    egress_configuration {
      egress_type       = "VPC"
      vpc_connector_arn = aws_apprunner_vpc_connector.main.arn
    }
  }

  health_check_configuration {
    protocol            = "HTTP"
    path                = "/v1/health"
    interval            = 10
    timeout             = 5
    healthy_threshold   = 1
    unhealthy_threshold = 5
  }

  tags = { Name = "${local.name_prefix}-padron" }

  depends_on = [
    aws_db_instance.postgres,
    aws_secretsmanager_secret_version.padron
  ]
}
