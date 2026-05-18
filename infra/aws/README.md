# Algo Diferente - AWS deployment (Terraform)

Infra-as-code para migrar Algo Diferente (V1.0 + padron-api) de Railway a AWS.

## Arquitectura

```
                  algodiferente.do  (Route 53)
                         |
                   ACM cert (TLS)
                         |
              App Runner V1.0 (1 vCPU, 2 GB)  --VPC Connector--+
                                                                |
              App Runner padron-api (.5 vCPU, 1 GB)            |
                  ^                                             |
                  | HMAC                                        v
                  |                                          RDS MySQL (priv, db.t4g.micro)
                  +-- V1.0 backend ---------+              +-- RDS Postgres (priv, db.t4g.micro)
                                            |              |
                                            v              ^
                                          S3 bucket  (uploads, signed URLs)

  Secrets Manager:
    algodiferente-prod/v1           (DB creds, JWT, API keys, ...)
    algodiferente-prod/padron-api   (DB creds, HMAC pepper, master secret)

  ECR:
    algodiferente-prod-v1
    algodiferente-prod-padron

  Deploy: GitHub Actions (OIDC) -> ECR push -> App Runner auto-redeploys
```

**Costo estimado** (us-east-1, min=1 instancia siempre encendida): **~USD 95-110/mes**
- App Runner V1.0 (1 vCPU/2 GB, min=1): $45
- App Runner padron-api (0.5 vCPU/1 GB, min=1): $22
- RDS MySQL t4g.micro single-AZ + 20 GB gp3: $14
- RDS Postgres t4g.micro single-AZ + 20 GB gp3: $14
- S3 + Route 53 + ACM + CloudWatch + ECR storage: ~$5

---

## Prerequisitos

Instalar localmente:

```powershell
# Terraform (>= 1.6)
winget install Hashicorp.Terraform

# AWS CLI (v2)
winget install Amazon.AWSCLI

# Docker Desktop (solo si vas a buildear imagenes localmente; GitHub Actions lo hace por defecto)
winget install Docker.DockerDesktop
```

Configurar AWS credentials:

```powershell
aws configure
# AWS Access Key ID:     <tu key>
# AWS Secret Access Key: <tu secret>
# Default region:        us-east-1
# Default output format: json

aws sts get-caller-identity  # debe imprimir tu cuenta
```

---

## Apply procedure (primera vez)

### 1. Configurar `terraform.tfvars`

```powershell
cd infra\aws
copy terraform.tfvars.example terraform.tfvars
notepad terraform.tfvars
```

Completa los secretos. Para generar 64 hex chars random:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Init + plan

```powershell
terraform init
terraform plan -out=tfplan
```

Revisa el plan. Deberian crearse ~40 recursos.

### 3. Bootstrap: crear ECR primero (sin App Runner)

App Runner falla si la imagen no existe en ECR. Apply solo ECR + base infra primero:

```powershell
terraform apply -target=aws_ecr_repository.v1 -target=aws_ecr_repository.padron -target=aws_iam_role.github_actions_deploy
```

### 4. Configurar GitHub repo secret

Obtener el role ARN:

```powershell
terraform output github_actions_role_arn
```

En GitHub: **Settings > Secrets and variables > Actions > New repository secret**:
- Name: `AWS_DEPLOY_ROLE_ARN`
- Value: el ARN del paso anterior

### 5. Primer push: GitHub Actions buildea y pushea las imagenes

```powershell
git push origin main
```

Esto dispara `.github/workflows/deploy-aws.yml`, que:
1. Buildea `V1.0/Dockerfile` y `padron-api/Dockerfile` desde el monorepo root.
2. Pushea ambas a ECR como `:latest` + `:<commit-sha>`.
3. Trigger redeploy en App Runner (esperan a que existan).

Verifica que las imagenes llegaron:

```powershell
aws ecr describe-images --repository-name algodiferente-prod-v1 --region us-east-1
aws ecr describe-images --repository-name algodiferente-prod-padron --region us-east-1
```

### 6. Apply completo (App Runner + Route 53 + ACM)

```powershell
terraform apply
```

Este apply va a:
- Crear las RDS (5-10 min cada una)
- Crear los App Runner services (3-5 min cada uno) y arrancan con las imagenes en ECR
- Crear ACM cert + DNS validation (1-2 min)
- Crear Route 53 records

### 7. Apuntar DNS del registrador a Route 53

Obtener los nameservers:

```powershell
terraform output route53_nameservers
```

En el registrador donde compraste `algodiferente.do` (probablemente NIC.DO o similar), cambiar los NS a los 4 que devuelve Terraform. Propagacion: 5 min - 48h, tipicamente 1 hora.

### 8. Verificar

```powershell
# App Runner URLs (.awsapprunner.com directos)
terraform output apprunner_v1_url
curl https://<el-url>/healthz       # debe responder { "status": "ok" }

# Una vez que DNS propaga
curl https://algodiferente.do/healthz
```

---

## Data migration (Fase 3)

Antes de cutover, migrar datos de Railway -> RDS + S3:

```powershell
# 1. Dump MySQL desde Railway
mysqldump --host <railway-mysql-host> --port <port> --user <user> -p <db_name> --single-transaction --routines --triggers > algodiferente-mysql.sql

# 2. Restore a RDS MySQL
# Antes: obtener password de RDS
terraform output -raw rds_mysql_password
mysql --host $(terraform output -raw rds_mysql_host) --user algodiferente -p algodiferente < algodiferente-mysql.sql

# 3. Dump Postgres del padron desde Railway
pg_dump --host <railway-pg-host> --port <port> --username <user> --no-owner --no-acl <db_name> > padron-pg.sql

# 4. Restore a RDS Postgres
terraform output -raw rds_postgres_password
psql --host $(terraform output -raw rds_postgres_host) --username padron_admin --dbname padron_electoral < padron-pg.sql

# 5. Copiar uploads/ a S3
# Bajar archivos de Railway (si los hay)
# rsync -avz railway:/app/V1.0/uploads ./uploads-from-railway
aws s3 sync ./uploads-from-railway s3://$(terraform output -raw s3_uploads_bucket)/ --acl private
```

Verificar row counts:

```powershell
mysql --host $(terraform output -raw rds_mysql_host) --user algodiferente -p -e "SELECT COUNT(*) FROM citizens; SELECT COUNT(*) FROM surveys;"

psql --host $(terraform output -raw rds_postgres_host) --username padron_admin --dbname padron_electoral -c "SELECT COUNT(*) FROM padron;"
```

---

## Cutover (Fase 5)

1. **Smoke test en la URL .awsapprunner.com** primero:
   ```powershell
   curl https://$(terraform output -raw apprunner_v1_url)/api/auth/login -X POST -H "Content-Type: application/json" -d '{"email":"admin@sistema.com","password":"<password>"}'
   ```

2. **Cambiar NS del registrador** (paso 7 de arriba si no lo hiciste antes).

3. **Esperar propagacion DNS**: `nslookup algodiferente.do 8.8.8.8` debe devolver el A/CNAME de App Runner.

4. **Actualizar CORS** en V1.0 si hace falta (ya esta listo en el codigo).

5. **Monitorear logs**: AWS Console > App Runner > algodiferente-prod-v1 > Logs (CloudWatch).

---

## Rollback

Si algo sale mal en AWS:
- DNS apunta a Railway de nuevo: cambiar NS de regreso al provider anterior, o crear A record en Route 53 apuntando al IP de Railway.
- Las DBs RDS siguen vivas; no perdes datos.
- Para destruir AWS y volver a Railway: `terraform destroy` (cuidado: pierde RDS, S3 tiene versioning de 30 dias).

---

## Operaciones comunes

### Rotar password de DB

1. Cambiar password en RDS Console (Modify > New master password).
2. Actualizar el secret en Secrets Manager (sobreescribe la version actual).
3. App Runner: redeploy manual (`aws apprunner start-deployment`) - lee el secret nuevo.

### Forzar redeploy de App Runner

```powershell
aws apprunner start-deployment --service-arn $(terraform output -raw apprunner_v1_arn 2>$null; aws apprunner list-services --query "ServiceSummaryList[?ServiceName=='algodiferente-prod-v1'].ServiceArn" --output text)
```

### Ver logs

```powershell
aws logs tail /aws/apprunner/algodiferente-prod-v1/application --follow --region us-east-1
```

### Backup manual de DB

```powershell
aws rds create-db-snapshot --db-instance-identifier algodiferente-prod-mysql --db-snapshot-identifier manual-$(Get-Date -Format yyyyMMdd-HHmm) --region us-east-1
```

---

## Troubleshooting

| Problema | Causa probable | Fix |
|----------|----------------|-----|
| `terraform apply` falla en App Runner: "Image not found in ECR" | Olvidaste paso 5 (push imagenes antes de App Runner) | Push manual via Docker o trigger workflow |
| GitHub Actions falla con "Could not assume role" | `AWS_DEPLOY_ROLE_ARN` no esta seteado o trust policy no match | Verifica `github_repo` en tfvars + branch en `github_actions_branches` |
| App Runner se queda en "Operation in progress" >15 min | Falla healthcheck (DB no alcanzable, app crashea) | Ver logs en CloudWatch; verifica VPC connector + SGs |
| Login en algodiferente.do devuelve 423 | Mismo bug de cuenta bloqueada que en Railway | Usar `ADMIN_RESET_EMAIL`/`ADMIN_RESET_PASSWORD` (env vars en App Runner) |
| CORS error desde frontend | Allowlist no incluye el dominio | Verificar `CORS_EXTRA_ORIGINS` env var en App Runner |

---

## Lo que NO esta en este Terraform

- **Bastion/jumpbox** para acceder a RDS desde tu maquina. Para correr migracion local necesitas o (a) un bastion EC2, o (b) abrir RDS publicamente temporalmente, o (c) usar `aws rds-db connect` con IAM auth. Documentar el approach elegido aqui.
- **CloudFront CDN** delante de App Runner. Util si crece el trafico estatico, pero agrega complejidad. Skipped por ahora.
- **WAF**. Considerar si hay ataques. ~$5/mes adicional.
- **Multi-AZ RDS**. Activar cambiando `multi_az = true` en rds.tf cuando importe HA (duplica costo).
- **CloudWatch alarms**. Solo logs estan habilitados; alarmas via CloudWatch hay que armarlas a mano o agregar `aws_cloudwatch_metric_alarm` resources.
