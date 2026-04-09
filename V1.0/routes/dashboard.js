const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const {
  Citizen, Report, Survey, SurveyResponse, Mobilization,
  MobilizationAttendance, Partner, PublicInstitution,
  AuditLog, AdminUser, DashboardConfig, Notification, sequelize
} = require('../models');
const { authenticate } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// GET /stats - Complete dashboard stats
router.get('/stats', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Total counts
    const [
      totalCitizens,
      totalReports,
      totalSurveys,
      totalMobilizations,
      totalPartners,
      totalInstitutions
    ] = await Promise.all([
      Citizen.count(),
      Report.count(),
      Survey.count(),
      Mobilization.count(),
      Partner.count(),
      PublicInstitution.count()
    ]);

    // New today
    const [
      newCitizensToday,
      newReportsToday,
      newSurveysToday
    ] = await Promise.all([
      Citizen.count({ where: { created_at: { [Op.gte]: today } } }),
      Report.count({ where: { created_at: { [Op.gte]: today } } }),
      Survey.count({ where: { created_at: { [Op.gte]: today } } })
    ]);

    // Reports by status
    const reportsByStatus = await Report.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['status'],
      raw: true
    });

    // Citizens by province (top 10)
    const citizensByProvince = await Citizen.findAll({
      attributes: [
        'province',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: { province: { [Op.ne]: null } },
      group: ['province'],
      order: [[sequelize.literal('count'), 'DESC']],
      limit: 10,
      raw: true
    });

    // Completitud de ciudadanos
    const [citizensComplete, citizensPending] = await Promise.all([
      Citizen.count({ where: { completion_status: 'COMPLETE' } }),
      Citizen.count({ where: { completion_status: 'PENDING' } })
    ]);

    // Registros ultimos 30 dias (real, no random)
    const last30Start = new Date();
    last30Start.setDate(last30Start.getDate() - 29);
    last30Start.setHours(0, 0, 0, 0);
    const registrationsLast30 = await Citizen.findAll({
      attributes: [
        [sequelize.fn('DATE', sequelize.col('created_at')), 'day'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: { created_at: { [Op.gte]: last30Start } },
      group: [sequelize.fn('DATE', sequelize.col('created_at'))],
      order: [[sequelize.literal('day'), 'ASC']],
      raw: true
    });

    // Recent activity (last 10 audit logs)
    const recentActivity = await AuditLog.findAll({
      include: [{
        model: AdminUser,
        as: 'user',
        attributes: ['id', 'full_name', 'email']
      }],
      order: [['created_at', 'DESC']],
      limit: 10
    });

    res.json({
      message: 'Estadisticas del dashboard obtenidas exitosamente',
      data: {
        totals: {
          citizens: totalCitizens,
          reports: totalReports,
          surveys: totalSurveys,
          mobilizations: totalMobilizations,
          partners: totalPartners,
          institutions: totalInstitutions
        },
        newToday: {
          citizens: newCitizensToday,
          reports: newReportsToday,
          surveys: newSurveysToday
        },
        completeness: {
          complete: citizensComplete,
          pending: citizensPending,
          complete_pct: totalCitizens > 0 ? Math.round((citizensComplete / totalCitizens) * 100) : 0
        },
        reportsByStatus,
        citizensByProvince,
        registrationsLast30,
        recentActivity
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas del dashboard:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas del dashboard' });
  }
});

// GET /kpis - KPI dashboard
router.get('/kpis', async (req, res) => {
  try {
    const now = new Date();
    const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

    // Citizen growth rate (this month vs last)
    const [citizensThisMonth, citizensLastMonth] = await Promise.all([
      Citizen.count({ where: { created_at: { [Op.gte]: startOfThisMonth } } }),
      Citizen.count({ where: { created_at: { [Op.gte]: startOfLastMonth, [Op.lte]: endOfLastMonth } } })
    ]);
    const citizenGrowthRate = citizensLastMonth > 0
      ? (((citizensThisMonth - citizensLastMonth) / citizensLastMonth) * 100).toFixed(2)
      : citizensThisMonth > 0 ? 100 : 0;

    // Survey response rate
    const [totalSurveys, totalResponses] = await Promise.all([
      Survey.count({ where: { status: 'ACTIVE' } }),
      SurveyResponse.count()
    ]);
    const surveyResponseRate = totalSurveys > 0
      ? (totalResponses / totalSurveys).toFixed(2)
      : 0;

    // Report resolution rate
    const [totalReports, resolvedReports] = await Promise.all([
      Report.count(),
      Report.count({ where: { status: 'RESOLVED' } })
    ]);
    const reportResolutionRate = totalReports > 0
      ? ((resolvedReports / totalReports) * 100).toFixed(2)
      : 0;

    // Average resolution time (resolved reports)
    const resolvedWithDates = await Report.findAll({
      attributes: [
        [sequelize.fn('AVG',
          sequelize.fn('TIMESTAMPDIFF',
            sequelize.literal('HOUR'),
            sequelize.col('created_at'),
            sequelize.col('updated_at')
          )
        ), 'avg_hours']
      ],
      where: { status: 'RESOLVED' },
      raw: true
    });
    const avgResolutionTimeHours = resolvedWithDates[0]?.avg_hours
      ? parseFloat(resolvedWithDates[0].avg_hours).toFixed(1)
      : 0;

    // Mobilization participation rate
    const [totalMobilizations, totalAttendance] = await Promise.all([
      Mobilization.count({ where: { status: { [Op.in]: ['ACTIVE', 'COMPLETED'] } } }),
      MobilizationAttendance.count()
    ]);
    const mobilizationParticipationRate = totalMobilizations > 0
      ? (totalAttendance / totalMobilizations).toFixed(2)
      : 0;

    // Active partners
    const activePartners = await Partner.count({ where: { active: true } });

    res.json({
      message: 'KPIs del dashboard obtenidos exitosamente',
      data: {
        citizenGrowthRate: parseFloat(citizenGrowthRate),
        citizensThisMonth,
        citizensLastMonth,
        surveyResponseRate: parseFloat(surveyResponseRate),
        reportResolutionRate: parseFloat(reportResolutionRate),
        avgResolutionTimeHours: parseFloat(avgResolutionTimeHours),
        mobilizationParticipationRate: parseFloat(mobilizationParticipationRate),
        activePartners
      }
    });
  } catch (err) {
    console.error('Error al obtener KPIs:', err);
    res.status(500).json({ error: 'Error al obtener KPIs del dashboard' });
  }
});

// GET /config - Get user's dashboard config
router.get('/config', async (req, res) => {
  try {
    let config = await DashboardConfig.findOne({
      where: { user_id: req.user.id }
    });

    if (!config) {
      // Return default config
      config = {
        user_id: req.user.id,
        widgets_order: ['stats', 'reports', 'citizens', 'activity'],
        default_filters: {},
        refresh_interval: 300
      };
    }

    res.json({
      message: 'Configuracion del dashboard obtenida exitosamente',
      data: config
    });
  } catch (err) {
    console.error('Error al obtener configuracion del dashboard:', err);
    res.status(500).json({ error: 'Error al obtener configuracion del dashboard' });
  }
});

// PUT /config - Save user's dashboard config
router.put('/config', async (req, res) => {
  try {
    const { widgets_order, default_filters, refresh_interval } = req.body;

    const [config, created] = await DashboardConfig.findOrCreate({
      where: { user_id: req.user.id },
      defaults: {
        user_id: req.user.id,
        widgets_order: widgets_order || ['stats', 'reports', 'citizens', 'activity'],
        default_filters: default_filters || {},
        refresh_interval: refresh_interval || 300
      }
    });

    if (!created) {
      const updateData = {};
      if (widgets_order !== undefined) updateData.widgets_order = widgets_order;
      if (default_filters !== undefined) updateData.default_filters = default_filters;
      if (refresh_interval !== undefined) updateData.refresh_interval = refresh_interval;
      await config.update(updateData);
    }

    res.json({
      message: 'Configuracion del dashboard guardada exitosamente',
      data: config
    });
  } catch (err) {
    console.error('Error al guardar configuracion del dashboard:', err);
    res.status(500).json({ error: 'Error al guardar configuracion del dashboard' });
  }
});

// GET /recent-activity - Last 20 audit log entries with user info
router.get('/recent-activity', async (req, res) => {
  try {
    const activity = await AuditLog.findAll({
      include: [{
        model: AdminUser,
        as: 'user',
        attributes: ['id', 'full_name', 'email', 'role']
      }],
      order: [['created_at', 'DESC']],
      limit: 20
    });

    res.json({
      message: 'Actividad reciente obtenida exitosamente',
      data: activity
    });
  } catch (err) {
    console.error('Error al obtener actividad reciente:', err);
    res.status(500).json({ error: 'Error al obtener actividad reciente' });
  }
});

// GET /realtime - Current realtime stats
router.get('/realtime', async (req, res) => {
  try {
    const [pendingNotifications, activeMobilizations] = await Promise.all([
      Notification.count({ where: { status: 'PENDING' } }),
      Mobilization.count({ where: { status: { [Op.in]: ['ACTIVE', 'IN_PROGRESS'] } } })
    ]);

    res.json({
      message: 'Estadisticas en tiempo real obtenidas exitosamente',
      data: {
        onlineUsers: 0, // Placeholder - implement with socket.io
        pendingNotifications,
        activeMobilizations
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas en tiempo real:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas en tiempo real' });
  }
});

module.exports = router;
