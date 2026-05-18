# ============================================================
# Route 53 hosted zone + ACM cert + App Runner custom domains.
#
# Si var.manage_dns_zone = true, creamos una zona nueva para var.domain_name.
# El registrador del dominio (donde compraste algodiferente.do) debe apuntar
# sus NS al output `route53_nameservers` para que la zona sea efectiva.
#
# Si manage_dns_zone = false, asumimos que la zona ya existe y la importamos
# por data source.
# ============================================================

resource "aws_route53_zone" "main" {
  count   = var.manage_dns_zone ? 1 : 0
  name    = var.domain_name
  comment = "${local.name_prefix} - managed by terraform"
}

data "aws_route53_zone" "main" {
  count        = var.manage_dns_zone ? 0 : 1
  name         = var.domain_name
  private_zone = false
}

locals {
  zone_id = var.manage_dns_zone ? aws_route53_zone.main[0].zone_id : data.aws_route53_zone.main[0].zone_id
}

# ============================================================
# ACM cert para algodiferente.do + www. Validacion DNS automatica.
# Debe estar en us-east-1 si fuera para CloudFront; para App Runner
# basta con la region donde corren los servicios.
# ============================================================
resource "aws_acm_certificate" "main" {
  domain_name               = var.domain_name
  subject_alternative_names = ["www.${var.domain_name}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "acm_validation" {
  for_each = {
    for dvo in aws_acm_certificate.main.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  }

  zone_id         = local.zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 60
  records         = [each.value.record]
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "main" {
  certificate_arn         = aws_acm_certificate.main.arn
  validation_record_fqdns = [for r in aws_route53_record.acm_validation : r.fqdn]
}

# ============================================================
# Custom domain associations - vinculan el dominio al servicio V1.0.
# padron-api queda interno (solo accesible desde V1.0 via URL .awsapprunner.com).
# ============================================================
resource "aws_apprunner_custom_domain_association" "v1_apex" {
  domain_name          = var.domain_name
  service_arn          = aws_apprunner_service.v1.arn
  enable_www_subdomain = true

  depends_on = [aws_acm_certificate_validation.main]
}

# App Runner expone dns_target (un CNAME) cuando la asociacion esta lista.
# Para el apex usamos ALIAS de Route 53 (no CNAME, ya que CNAME-at-apex no
# es estandar). Para www usamos CNAME comun.
#
# App Runner hosted zone IDs por region (referencia oficial):
# https://docs.aws.amazon.com/general/latest/gr/apprunner.html
locals {
  apprunner_hosted_zone_id_by_region = {
    "us-east-1"      = "Z01915732ZBZKC8D3X21"
    "us-east-2"      = "Z0224347AD7KVHMLOX31"
    "us-west-2"      = "Z02243383FTQ64HJ5772"
    "eu-west-1"      = "Z087551914Z2PCAU0QHMW"
    "ap-northeast-1" = "Z08491812XW6IPYLR6CCA"
    "ap-southeast-1" = "Z09819469CZ3KQ8PEXEY"
    "ap-southeast-2" = "Z03657511HQ21XJEUS9C"
  }
  apprunner_zone_id = lookup(local.apprunner_hosted_zone_id_by_region, var.region, "Z01915732ZBZKC8D3X21")
}

resource "aws_route53_record" "apex" {
  zone_id = local.zone_id
  name    = var.domain_name
  type    = "A"

  alias {
    name                   = aws_apprunner_custom_domain_association.v1_apex.dns_target
    zone_id                = local.apprunner_zone_id
    evaluate_target_health = true
  }
}

resource "aws_route53_record" "www" {
  zone_id = local.zone_id
  name    = "www.${var.domain_name}"
  type    = "A"

  alias {
    name                   = aws_apprunner_custom_domain_association.v1_apex.dns_target
    zone_id                = local.apprunner_zone_id
    evaluate_target_health = true
  }
}
