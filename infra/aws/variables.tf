variable "region" {
  description = "AWS region for all resources"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment name (prod, staging)"
  type        = string
  default     = "prod"
}

variable "project_prefix" {
  description = "Resource name prefix"
  type        = string
  default     = "algodiferente"
}

variable "domain_name" {
  description = "Apex domain to host the app under (e.g., algodiferente.do)"
  type        = string
  default     = "algodiferente.do"
}

variable "manage_dns_zone" {
  description = "If true, create Route 53 hosted zone for domain_name. Set to false if the zone already exists."
  type        = bool
  default     = true
}

# ============================================================
# Databases
# ============================================================
variable "mysql_engine_version" {
  description = "RDS MySQL engine version"
  type        = string
  default     = "8.0"
}

variable "mysql_instance_class" {
  description = "RDS MySQL instance class"
  type        = string
  default     = "db.t4g.micro"
}

variable "mysql_allocated_storage_gb" {
  description = "RDS MySQL storage in GB (gp3)"
  type        = number
  default     = 20
}

variable "mysql_db_name" {
  description = "MySQL database name"
  type        = string
  default     = "algodiferente"
}

variable "mysql_master_username" {
  description = "MySQL master username"
  type        = string
  default     = "algodiferente"
}

variable "postgres_engine_version" {
  description = "RDS PostgreSQL engine version"
  type        = string
  default     = "16.4"
}

variable "postgres_instance_class" {
  description = "RDS PostgreSQL instance class"
  type        = string
  default     = "db.t4g.micro"
}

variable "postgres_allocated_storage_gb" {
  description = "RDS PostgreSQL storage in GB (gp3). Bump to 50+ once padron data is loaded."
  type        = number
  default     = 20
}

variable "postgres_db_name" {
  description = "PostgreSQL database name"
  type        = string
  default     = "padron_electoral"
}

variable "postgres_master_username" {
  description = "PostgreSQL master username"
  type        = string
  default     = "padron_admin"
}

# ============================================================
# App Runner (deploy desde ECR; GitHub Actions buildea + pushea)
# ============================================================
variable "v1_cpu" {
  description = "App Runner CPU for V1.0 (one of: 256, 512, 1024, 2048, 4096 millicpu)"
  type        = string
  default     = "1024"
}

variable "v1_memory" {
  description = "App Runner memory for V1.0 (MB)"
  type        = string
  default     = "2048"
}

variable "v1_min_size" {
  description = "Minimum App Runner instances for V1.0 (0 = scale-to-zero)"
  type        = number
  default     = 1
}

variable "v1_max_size" {
  description = "Maximum App Runner instances for V1.0"
  type        = number
  default     = 5
}

variable "padron_cpu" {
  description = "App Runner CPU for padron-api"
  type        = string
  default     = "512"
}

variable "padron_memory" {
  description = "App Runner memory for padron-api"
  type        = string
  default     = "1024"
}

variable "padron_min_size" {
  description = "Minimum App Runner instances for padron-api"
  type        = number
  default     = 1
}

variable "padron_max_size" {
  description = "Maximum App Runner instances for padron-api"
  type        = number
  default     = 3
}

# ============================================================
# Application secrets (set via terraform.tfvars or env TF_VAR_*)
# ============================================================
variable "jwt_secret" {
  description = "JWT signing secret for V1.0 backend (64+ hex chars)"
  type        = string
  sensitive   = true
}

variable "jwt_refresh_secret" {
  description = "JWT refresh signing secret for V1.0 backend"
  type        = string
  sensitive   = true
}

variable "anthropic_api_key" {
  description = "Anthropic Claude API key"
  type        = string
  sensitive   = true
}

variable "google_maps_api_key" {
  description = "Google Maps API key (optional, leave empty if not used)"
  type        = string
  sensitive   = true
  default     = ""
}

variable "audit_cedula_pepper" {
  description = "HMAC pepper for cedula hashing in padron-api audit log (64 hex chars)"
  type        = string
  sensitive   = true
}

variable "padron_master_secret" {
  description = "Master secret used by padron-api to derive consumer HMAC secrets"
  type        = string
  sensitive   = true
}

variable "padron_consumer_id" {
  description = "Pre-seeded consumer ID for V1.0 -> padron-api auth (auto-seeded by padron-api on startup via PADRON_AUTOSEED_ID)"
  type        = string
  default     = "algo-diferente-backend"
}

variable "smtp_host" {
  description = "SMTP host (optional)"
  type        = string
  default     = ""
}

variable "smtp_port" {
  description = "SMTP port (optional)"
  type        = string
  default     = "587"
}

variable "smtp_user" {
  description = "SMTP user (optional)"
  type        = string
  default     = ""
}

variable "smtp_password" {
  description = "SMTP password (optional)"
  type        = string
  sensitive   = true
  default     = ""
}

variable "smtp_from" {
  description = "SMTP from address"
  type        = string
  default     = "noreply@algodiferente.do"
}

variable "twilio_account_sid" {
  description = "Twilio Account SID (optional)"
  type        = string
  default     = ""
}

variable "twilio_auth_token" {
  description = "Twilio auth token (optional)"
  type        = string
  sensitive   = true
  default     = ""
}

variable "twilio_phone_number" {
  description = "Twilio sender phone number (optional)"
  type        = string
  default     = ""
}
