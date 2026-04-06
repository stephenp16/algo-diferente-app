module.exports = {
  // Report statuses
  REPORT_STATUS: {
    CREATED: 'CREATED',
    SENT: 'SENT',
    IN_PROGRESS: 'IN_PROGRESS',
    RESOLVED: 'RESOLVED',
    REJECTED: 'REJECTED'
  },

  REPORT_PRIORITY: {
    LOW: 'LOW',
    NORMAL: 'NORMAL',
    HIGH: 'HIGH',
    URGENT: 'URGENT'
  },

  REPORT_CATEGORIES: [
    'infrastructure', 'service', 'crime', 'health',
    'education', 'environment', 'transport', 'other'
  ],

  // Survey statuses
  SURVEY_STATUS: {
    DRAFT: 'DRAFT',
    ACTIVE: 'ACTIVE',
    CLOSED: 'CLOSED',
    ARCHIVED: 'ARCHIVED'
  },

  SURVEY_TYPES: ['OPINION', 'SEGMENTATION', 'MARKETING', 'SATISFACTION'],

  // Mobilization statuses
  MOBILIZATION_STATUS: {
    PENDING_PROPOSAL: 'PENDING_PROPOSAL',
    APPROVED: 'APPROVED',
    ACTIVE: 'ACTIVE',
    IN_PROGRESS: 'IN_PROGRESS',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED',
    REJECTED: 'REJECTED'
  },

  MOBILIZATION_CATEGORIES: [
    'POLITICAL', 'LABOR', 'ENVIRONMENTAL', 'SOCIAL',
    'EDUCATION', 'HEALTH', 'HUMAN_RIGHTS', 'OTHER'
  ],

  // User roles
  ROLES: {
    SUPERADMIN: 'SUPERADMIN',
    ADMIN: 'ADMIN',
    PARTNER: 'PARTNER',
    INSTITUTION: 'INSTITUTION'
  },

  // Partner plans
  PARTNER_PLANS: {
    BASIC: 'BASIC',
    PRO: 'PRO',
    ENTERPRISE: 'ENTERPRISE'
  },

  PARTNER_TYPES: ['BUSINESS', 'NGO', 'PARTY', 'GOVERNMENT'],

  // Notification types
  NOTIFICATION_TYPES: ['EMAIL', 'SMS', 'PUSH', 'WEBHOOK'],

  // Payment statuses
  PAYMENT_STATUS: {
    PENDING: 'PENDING',
    PROCESSING: 'PROCESSING',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED',
    REFUNDED: 'REFUNDED'
  },

  // Biometric statuses
  BIOMETRIC_STATUS: {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    MANUAL_REVIEW: 'MANUAL_REVIEW',
    FAILED: 'FAILED'
  },

  // Social platforms
  SOCIAL_PLATFORMS: [
    'WHATSAPP', 'INSTAGRAM', 'INSTAGRAM_STORY',
    'TIKTOK', 'EMAIL', 'TWITTER', 'TELEGRAM', 'SMS'
  ],

  // Influencer levels
  INFLUENCER_LEVELS: ['NOVICE', 'AMATEUR', 'PRO', 'MEGA', 'AMBASSADOR'],

  // Chat message types
  CHAT_MESSAGE_TYPES: ['USER', 'BOT', 'HUMAN'],

  // Dominican Republic provinces
  DR_PROVINCES: [
    'Azua', 'Bahoruco', 'Barahona', 'Dajabon', 'Distrito Nacional',
    'Duarte', 'El Seibo', 'Elias Pina', 'Espaillat', 'Hato Mayor',
    'Hermanas Mirabal', 'Independencia', 'La Altagracia', 'La Romana',
    'La Vega', 'Maria Trinidad Sanchez', 'Monsenor Nouel', 'Monte Cristi',
    'Monte Plata', 'Pedernales', 'Peravia', 'Puerto Plata',
    'Samana', 'San Cristobal', 'San Jose de Ocoa', 'San Juan',
    'San Pedro de Macoris', 'Sanchez Ramirez', 'Santiago',
    'Santiago Rodriguez', 'Santo Domingo', 'Valverde'
  ],

  // Default permissions
  DEFAULT_PERMISSIONS: [
    // Citizens
    'citizens.view', 'citizens.create', 'citizens.update', 'citizens.delete', 'citizens.export',
    // Surveys
    'surveys.view', 'surveys.create', 'surveys.update', 'surveys.delete', 'surveys.responses',
    // Reports
    'reports.view', 'reports.create', 'reports.update', 'reports.delete', 'reports.assign',
    // Institutions
    'institutions.view', 'institutions.create', 'institutions.update', 'institutions.delete',
    // Partners
    'partners.view', 'partners.create', 'partners.update', 'partners.delete',
    // Landing Pages
    'landing_pages.view', 'landing_pages.create', 'landing_pages.update', 'landing_pages.delete',
    // Analytics
    'analytics.view', 'analytics.create', 'analytics.export',
    // Biometric
    'biometric.view', 'biometric.verify', 'biometric.review',
    // Social
    'social.view', 'social.manage',
    // Chatbot
    'chatbot.view', 'chatbot.manage', 'chatbot.knowledge',
    // Mobilizations
    'mobilizations.view', 'mobilizations.create', 'mobilizations.approve', 'mobilizations.manage',
    // Admin
    'admin.users', 'admin.roles', 'admin.permissions', 'admin.system',
    // Notifications
    'notifications.view', 'notifications.send',
    // Dashboard
    'dashboard.view', 'dashboard.config',
    // Data
    'data.pipelines', 'data.quality', 'data.master',
    // Compliance
    'compliance.view', 'compliance.manage'
  ]
};
