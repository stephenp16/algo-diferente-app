const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// ============================================================
// Load all models
// ============================================================
const Citizen = require('./Citizen')(sequelize, DataTypes);
const Survey = require('./Survey')(sequelize, DataTypes);
const SurveyResponse = require('./SurveyResponse')(sequelize, DataTypes);
const Report = require('./Report')(sequelize, DataTypes);
const PublicInstitution = require('./PublicInstitution')(sequelize, DataTypes);
const Partner = require('./Partner')(sequelize, DataTypes);
const LandingPage = require('./LandingPage')(sequelize, DataTypes);
const AdminUser = require('./AdminUser')(sequelize, DataTypes);
const AuditLog = require('./AuditLog')(sequelize, DataTypes);
const ReportPhoto = require('./ReportPhoto')(sequelize, DataTypes);
const Notification = require('./Notification')(sequelize, DataTypes);
const DashboardConfig = require('./DashboardConfig')(sequelize, DataTypes);

// Analytics
const AnalyticsSegment = require('./AnalyticsSegment')(sequelize, DataTypes);
const AnalyticsReport = require('./AnalyticsReport')(sequelize, DataTypes);
const MlPrediction = require('./MlPrediction')(sequelize, DataTypes);

// Biometric
const BiometricVerification = require('./BiometricVerification')(sequelize, DataTypes);
const BiometricFraudAlert = require('./BiometricFraudAlert')(sequelize, DataTypes);
const DocumentImage = require('./DocumentImage')(sequelize, DataTypes);

// Social
const SocialShare = require('./SocialShare')(sequelize, DataTypes);
const SocialShareTracking = require('./SocialShareTracking')(sequelize, DataTypes);
const SocialInfluencer = require('./SocialInfluencer')(sequelize, DataTypes);
const ReferralReward = require('./ReferralReward')(sequelize, DataTypes);

// Chatbot
const ChatConversation = require('./ChatConversation')(sequelize, DataTypes);
const ChatMessage = require('./ChatMessage')(sequelize, DataTypes);
const ChatResponseAnalytics = require('./ChatResponseAnalytics')(sequelize, DataTypes);
const ChatEscalation = require('./ChatEscalation')(sequelize, DataTypes);
const ChatKnowledgeBase = require('./ChatKnowledgeBase')(sequelize, DataTypes);

// Mobilizations
const Mobilization = require('./Mobilization')(sequelize, DataTypes);
const MobilizationAttendance = require('./MobilizationAttendance')(sequelize, DataTypes);
const MobilizationDonation = require('./MobilizationDonation')(sequelize, DataTypes);
const MobilizationBudget = require('./MobilizationBudget')(sequelize, DataTypes);
const MobilizationChat = require('./MobilizationChat')(sequelize, DataTypes);
const MobilizationApproval = require('./MobilizationApproval')(sequelize, DataTypes);
const MobilizationPostReport = require('./MobilizationPostReport')(sequelize, DataTypes);
const MobilizationInterested = require('./MobilizationInterested')(sequelize, DataTypes);

// Admin & Enterprise
const Role = require('./Role')(sequelize, DataTypes);
const Permission = require('./Permission')(sequelize, DataTypes);
const RolePermission = require('./RolePermission')(sequelize, DataTypes);
const UserRole = require('./UserRole')(sequelize, DataTypes);
const Department = require('./Department')(sequelize, DataTypes);
const ApprovalWorkflow = require('./ApprovalWorkflow')(sequelize, DataTypes);
const ApprovalStep = require('./ApprovalStep')(sequelize, DataTypes);
const ApprovalRequest = require('./ApprovalRequest')(sequelize, DataTypes);
const Template = require('./Template')(sequelize, DataTypes);
const SystemConfig = require('./SystemConfig')(sequelize, DataTypes);
const DataPipeline = require('./DataPipeline')(sequelize, DataTypes);
const DataTransformation = require('./DataTransformation')(sequelize, DataTypes);
const DataQualityRule = require('./DataQualityRule')(sequelize, DataTypes);
const MasterRecord = require('./MasterRecord')(sequelize, DataTypes);
const DuplicateGroup = require('./DuplicateGroup')(sequelize, DataTypes);
const CompliancePolicy = require('./CompliancePolicy')(sequelize, DataTypes);
const ConsentRecord = require('./ConsentRecord')(sequelize, DataTypes);

// PED (Partido Esperanza Democratica) - afiliacion
const Member = require('./Member')(sequelize, DataTypes);

// ============================================================
// Associations
// ============================================================

// --- Citizens ---
Citizen.hasMany(SurveyResponse, { foreignKey: 'citizen_id' });
Citizen.hasMany(Report, { foreignKey: 'citizen_id' });
Citizen.hasOne(BiometricVerification, { foreignKey: 'citizen_id' });
Citizen.hasOne(SocialInfluencer, { foreignKey: 'citizen_id' });
Citizen.hasMany(SocialShare, { foreignKey: 'user_id' });
Citizen.hasMany(ChatConversation, { foreignKey: 'citizen_id' });
Citizen.hasMany(MobilizationAttendance, { foreignKey: 'citizen_id' });
Citizen.hasMany(MobilizationDonation, { foreignKey: 'donor_id' });
Citizen.hasMany(ConsentRecord, { foreignKey: 'citizen_id' });
Citizen.hasMany(Notification, { foreignKey: 'citizen_id' });

// --- Surveys ---
Survey.belongsTo(AdminUser, { foreignKey: 'creator_id', as: 'creator' });
Survey.belongsTo(Partner, { foreignKey: 'partner_id' });
Survey.hasMany(SurveyResponse, { foreignKey: 'survey_id' });
SurveyResponse.belongsTo(Survey, { foreignKey: 'survey_id' });
SurveyResponse.belongsTo(Citizen, { foreignKey: 'citizen_id' });

// --- Reports ---
Report.belongsTo(Citizen, { foreignKey: 'citizen_id' });
Report.belongsTo(PublicInstitution, { foreignKey: 'destination_institution_id', as: 'institution' });
Report.hasMany(ReportPhoto, { foreignKey: 'report_id' });
Report.hasMany(Notification, { foreignKey: 'report_id' });
ReportPhoto.belongsTo(Report, { foreignKey: 'report_id' });

// --- Partners & Landing Pages ---
Partner.hasMany(LandingPage, { foreignKey: 'partner_id' });
Partner.hasMany(Survey, { foreignKey: 'partner_id' });
Partner.hasMany(AnalyticsSegment, { foreignKey: 'partner_id' });
Partner.hasMany(AnalyticsReport, { foreignKey: 'partner_id' });
LandingPage.belongsTo(Partner, { foreignKey: 'partner_id' });

// --- Admin Users ---
AdminUser.belongsTo(Partner, { foreignKey: 'partner_id' });
AdminUser.belongsTo(PublicInstitution, { foreignKey: 'institution_id' });
AdminUser.hasMany(AuditLog, { foreignKey: 'user_id' });
AdminUser.hasMany(Survey, { foreignKey: 'creator_id' });
AuditLog.belongsTo(AdminUser, { foreignKey: 'user_id', as: 'user' });

// --- Notifications ---
Notification.belongsTo(Report, { foreignKey: 'report_id' });
Notification.belongsTo(Citizen, { foreignKey: 'citizen_id' });

// --- Analytics ---
AnalyticsSegment.belongsTo(Partner, { foreignKey: 'partner_id' });
AnalyticsReport.belongsTo(Partner, { foreignKey: 'partner_id' });

// --- Biometric ---
BiometricVerification.belongsTo(Citizen, { foreignKey: 'citizen_id' });
BiometricVerification.belongsTo(AdminUser, { foreignKey: 'verifier_user_id', as: 'verifier' });
BiometricVerification.hasMany(BiometricFraudAlert, { foreignKey: 'verification_id' });
BiometricVerification.hasMany(DocumentImage, { foreignKey: 'verification_id' });
BiometricFraudAlert.belongsTo(BiometricVerification, { foreignKey: 'verification_id' });
DocumentImage.belongsTo(BiometricVerification, { foreignKey: 'verification_id' });

// --- Social ---
SocialShare.belongsTo(Citizen, { foreignKey: 'user_id' });
SocialShare.hasMany(SocialShareTracking, { foreignKey: 'share_id' });
SocialShareTracking.belongsTo(SocialShare, { foreignKey: 'share_id' });
SocialInfluencer.belongsTo(Citizen, { foreignKey: 'citizen_id' });
ReferralReward.belongsTo(Citizen, { foreignKey: 'referrer_id', as: 'referrer' });
ReferralReward.belongsTo(Citizen, { foreignKey: 'referred_id', as: 'referred' });

// --- Chatbot ---
ChatConversation.belongsTo(Citizen, { foreignKey: 'citizen_id' });
ChatConversation.hasMany(ChatMessage, { foreignKey: 'conversation_id' });
ChatConversation.hasMany(ChatEscalation, { foreignKey: 'conversation_id' });
ChatMessage.belongsTo(ChatConversation, { foreignKey: 'conversation_id' });
ChatEscalation.belongsTo(ChatConversation, { foreignKey: 'conversation_id' });
ChatEscalation.belongsTo(AdminUser, { foreignKey: 'assigned_agent_id', as: 'agent' });
ChatKnowledgeBase.belongsTo(AdminUser, { foreignKey: 'created_by', as: 'author' });

// --- Mobilizations ---
Mobilization.belongsTo(Citizen, { foreignKey: 'creator_id', as: 'creator' });
Mobilization.belongsTo(AdminUser, { foreignKey: 'approved_by', as: 'approver' });
Mobilization.hasMany(MobilizationAttendance, { foreignKey: 'mobilization_id' });
Mobilization.hasMany(MobilizationDonation, { foreignKey: 'mobilization_id' });
Mobilization.hasMany(MobilizationBudget, { foreignKey: 'mobilization_id' });
Mobilization.hasMany(MobilizationChat, { foreignKey: 'mobilization_id' });
Mobilization.hasMany(MobilizationApproval, { foreignKey: 'mobilization_id' });
Mobilization.hasOne(MobilizationPostReport, { foreignKey: 'mobilization_id' });
Mobilization.hasMany(MobilizationInterested, { foreignKey: 'mobilization_id' });

MobilizationAttendance.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationAttendance.belongsTo(Citizen, { foreignKey: 'citizen_id' });
MobilizationDonation.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationDonation.belongsTo(Citizen, { foreignKey: 'donor_id', as: 'donor' });
MobilizationBudget.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationChat.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationChat.belongsTo(Citizen, { foreignKey: 'user_id' });
MobilizationApproval.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationApproval.belongsTo(AdminUser, { foreignKey: 'admin_id', as: 'admin' });
MobilizationPostReport.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationPostReport.belongsTo(Citizen, { foreignKey: 'organizer_id', as: 'organizer' });
MobilizationInterested.belongsTo(Mobilization, { foreignKey: 'mobilization_id' });
MobilizationInterested.belongsTo(Citizen, { foreignKey: 'citizen_id' });

// --- Roles & Permissions ---
Role.belongsToMany(Permission, { through: RolePermission, foreignKey: 'role_id' });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: 'permission_id' });
AdminUser.belongsToMany(Role, { through: UserRole, foreignKey: 'user_id' });
Role.belongsToMany(AdminUser, { through: UserRole, foreignKey: 'role_id' });

// --- Department ---
Department.belongsTo(Department, { foreignKey: 'parent_id', as: 'parent' });
Department.hasMany(Department, { foreignKey: 'parent_id', as: 'children' });
Department.belongsTo(AdminUser, { foreignKey: 'manager_id', as: 'manager' });

// --- Approval Workflows ---
ApprovalWorkflow.hasMany(ApprovalStep, { foreignKey: 'workflow_id' });
ApprovalStep.belongsTo(ApprovalWorkflow, { foreignKey: 'workflow_id' });
ApprovalStep.belongsTo(Role, { foreignKey: 'approver_role_id' });
ApprovalRequest.belongsTo(ApprovalWorkflow, { foreignKey: 'workflow_id' });
ApprovalRequest.belongsTo(AdminUser, { foreignKey: 'requested_by', as: 'requester' });
ApprovalRequest.belongsTo(AdminUser, { foreignKey: 'approved_by', as: 'approverUser' });

// --- Data Pipelines ---
DataPipeline.hasMany(DataTransformation, { foreignKey: 'pipeline_id' });
DataTransformation.belongsTo(DataPipeline, { foreignKey: 'pipeline_id' });

// --- Consent ---
ConsentRecord.belongsTo(Citizen, { foreignKey: 'citizen_id' });

// --- Templates ---
Template.belongsTo(AdminUser, { foreignKey: 'created_by', as: 'author' });

// --- Compliance ---
CompliancePolicy.belongsTo(AdminUser, { foreignKey: 'owner_id', as: 'owner' });

// --- Dashboard Config ---
DashboardConfig.belongsTo(AdminUser, { foreignKey: 'user_id' });

// --- Members (PED affiliation) ---
Citizen.hasOne(Member, { foreignKey: 'citizen_id', as: 'membership' });
Member.belongsTo(Citizen, { foreignKey: 'citizen_id', as: 'citizen' });
Member.belongsTo(AdminUser, { foreignKey: 'confirmed_by_user_id', as: 'confirmedByUser' });

// ============================================================
// Export all models
// ============================================================
module.exports = {
  sequelize,
  Citizen,
  Survey,
  SurveyResponse,
  Report,
  PublicInstitution,
  Partner,
  LandingPage,
  AdminUser,
  AuditLog,
  ReportPhoto,
  Notification,
  DashboardConfig,
  AnalyticsSegment,
  AnalyticsReport,
  MlPrediction,
  BiometricVerification,
  BiometricFraudAlert,
  DocumentImage,
  SocialShare,
  SocialShareTracking,
  SocialInfluencer,
  ReferralReward,
  ChatConversation,
  ChatMessage,
  ChatResponseAnalytics,
  ChatEscalation,
  ChatKnowledgeBase,
  Mobilization,
  MobilizationAttendance,
  MobilizationDonation,
  MobilizationBudget,
  MobilizationChat,
  MobilizationApproval,
  MobilizationPostReport,
  MobilizationInterested,
  Role,
  Permission,
  RolePermission,
  UserRole,
  Department,
  ApprovalWorkflow,
  ApprovalStep,
  ApprovalRequest,
  Template,
  SystemConfig,
  DataPipeline,
  DataTransformation,
  DataQualityRule,
  MasterRecord,
  DuplicateGroup,
  CompliancePolicy,
  ConsentRecord,
  Member
};
