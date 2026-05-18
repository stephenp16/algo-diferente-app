# ============================================================
# IAM roles para App Runner.
#
# - apprunner_access: rol que App Runner asume para PULL imagenes de ECR
#   (no se usa si deployamos desde GitHub).
# - apprunner_instance_v1: rol asumido por la TASK (proceso Node) de V1.0,
#   permite acceso a S3 (uploads) y Secrets Manager.
# - apprunner_instance_padron: rol de la task de padron-api (solo Secrets
#   Manager, no necesita S3).
# ============================================================

# --- Trust policy comun (App Runner tasks asumen estos roles) ---
data "aws_iam_policy_document" "apprunner_tasks_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["tasks.apprunner.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "apprunner_build_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["build.apprunner.amazonaws.com"]
    }
  }
}

# --- V1.0 instance role: S3 + Secrets ---
resource "aws_iam_role" "apprunner_instance_v1" {
  name               = "${local.name_prefix}-apprunner-v1-instance"
  assume_role_policy = data.aws_iam_policy_document.apprunner_tasks_trust.json
}

data "aws_iam_policy_document" "v1_s3_access" {
  statement {
    sid    = "S3UploadsRW"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:DeleteObject",
      "s3:ListBucket"
    ]
    resources = [
      aws_s3_bucket.uploads.arn,
      "${aws_s3_bucket.uploads.arn}/*"
    ]
  }
}

data "aws_iam_policy_document" "v1_secrets_access" {
  statement {
    sid       = "ReadV1Secrets"
    effect    = "Allow"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.v1.arn]
  }
}

resource "aws_iam_role_policy" "v1_s3" {
  role   = aws_iam_role.apprunner_instance_v1.id
  name   = "s3-uploads-access"
  policy = data.aws_iam_policy_document.v1_s3_access.json
}

resource "aws_iam_role_policy" "v1_secrets" {
  role   = aws_iam_role.apprunner_instance_v1.id
  name   = "secrets-access"
  policy = data.aws_iam_policy_document.v1_secrets_access.json
}

# --- padron-api instance role: solo Secrets ---
resource "aws_iam_role" "apprunner_instance_padron" {
  name               = "${local.name_prefix}-apprunner-padron-instance"
  assume_role_policy = data.aws_iam_policy_document.apprunner_tasks_trust.json
}

data "aws_iam_policy_document" "padron_secrets_access" {
  statement {
    sid       = "ReadPadronSecrets"
    effect    = "Allow"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.padron.arn]
  }
}

resource "aws_iam_role_policy" "padron_secrets" {
  role   = aws_iam_role.apprunner_instance_padron.id
  name   = "secrets-access"
  policy = data.aws_iam_policy_document.padron_secrets_access.json
}
