# ============================================================
# GitHub Actions OIDC -> AWS IAM role (sin long-lived access keys).
# El workflow .github/workflows/deploy-aws.yml asume este rol via STS
# y obtiene credenciales temporales para hacer push a ECR.
# ============================================================

variable "github_repo" {
  description = "GitHub org/repo (e.g., stephenp16/algo-diferente-app) - usado para limitar OIDC trust"
  type        = string
}

variable "github_actions_branches" {
  description = "Branches que pueden hacer deploy (pueden incluir tags como refs/tags/v*)"
  type        = list(string)
  default     = ["main"]
}

# OIDC provider - una sola vez por cuenta AWS
resource "aws_iam_openid_connect_provider" "github" {
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  # Thumbprint de GitHub's OIDC cert; AWS lo valida automaticamente desde 2023.
  # Esta lista es un fallback historico - GitHub la rota a veces pero AWS la verifica.
  thumbprint_list = [
    "6938fd4d98bab03faadb97b34396831e3780aea1",
    "1c58a3a8518e8759bf075b76b750d4f2df264fcd"
  ]
}

data "aws_iam_policy_document" "github_actions_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [for b in var.github_actions_branches : "repo:${var.github_repo}:ref:refs/heads/${b}"]
    }
  }
}

resource "aws_iam_role" "github_actions_deploy" {
  name               = "${local.name_prefix}-github-actions-deploy"
  assume_role_policy = data.aws_iam_policy_document.github_actions_trust.json
}

# Permisos: push a ECR + trigger redeploy en App Runner (opcional, App Runner
# detecta nuevas imagenes automaticamente, pero podemos forzar deploy).
data "aws_iam_policy_document" "github_actions_deploy" {
  statement {
    sid    = "ECRAuth"
    effect = "Allow"
    actions = [
      "ecr:GetAuthorizationToken"
    ]
    resources = ["*"]
  }

  statement {
    sid    = "ECRPushPull"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:GetDownloadUrlForLayer",
      "ecr:BatchGetImage",
      "ecr:InitiateLayerUpload",
      "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload",
      "ecr:PutImage"
    ]
    resources = [
      aws_ecr_repository.v1.arn,
      aws_ecr_repository.padron.arn
    ]
  }

  statement {
    sid    = "AppRunnerDeploy"
    effect = "Allow"
    actions = [
      "apprunner:StartDeployment",
      "apprunner:DescribeService"
    ]
    resources = [
      aws_apprunner_service.v1.arn,
      aws_apprunner_service.padron.arn
    ]
  }
}

resource "aws_iam_role_policy" "github_actions_deploy" {
  role   = aws_iam_role.github_actions_deploy.id
  name   = "deploy-permissions"
  policy = data.aws_iam_policy_document.github_actions_deploy.json
}

output "github_actions_role_arn" {
  description = "ARN del rol que GitHub Actions asume - copialo a repo secret AWS_DEPLOY_ROLE_ARN"
  value       = aws_iam_role.github_actions_deploy.arn
}
