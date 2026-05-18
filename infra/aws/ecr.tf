# ============================================================
# ECR repositories - una por servicio.
# Las imagenes las pushea GitHub Actions (.github/workflows/deploy-aws.yml).
# App Runner se suscribe a tags ":latest" y redeploys automaticamente.
# ============================================================

resource "aws_ecr_repository" "v1" {
  name                 = "${local.name_prefix}-v1"
  image_tag_mutability = "MUTABLE"  # permite :latest movable
  force_delete         = false

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }

  tags = { Name = "${local.name_prefix}-v1" }
}

resource "aws_ecr_repository" "padron" {
  name                 = "${local.name_prefix}-padron"
  image_tag_mutability = "MUTABLE"
  force_delete         = false

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }

  tags = { Name = "${local.name_prefix}-padron" }
}

# Lifecycle policy: mantener solo las ultimas 10 imagenes para limitar costo
resource "aws_ecr_lifecycle_policy" "v1" {
  repository = aws_ecr_repository.v1.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep last 10 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}

resource "aws_ecr_lifecycle_policy" "padron" {
  repository = aws_ecr_repository.padron.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep last 10 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}

# ============================================================
# IAM role que App Runner asume para hacer pull de las imagenes ECR
# ============================================================
resource "aws_iam_role" "apprunner_access" {
  name               = "${local.name_prefix}-apprunner-ecr-access"
  assume_role_policy = data.aws_iam_policy_document.apprunner_build_trust.json
}

resource "aws_iam_role_policy_attachment" "apprunner_access" {
  role       = aws_iam_role.apprunner_access.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSAppRunnerServicePolicyForECRAccess"
}
