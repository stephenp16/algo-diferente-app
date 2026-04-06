const cron = require('node-cron');
const { Op } = require('sequelize');

let models = null;
let emailService = null;
let smsService = null;

const init = (db, email, sms) => {
  models = db;
  emailService = email;
  smsService = sms;

  // Process pending notifications every minute
  cron.schedule('* * * * *', processNotifications);

  // Generate daily analytics report at 6 AM
  cron.schedule('0 6 * * *', generateDailyStats);

  // Check mobilization reminders every hour
  cron.schedule('0 * * * *', sendMobilizationReminders);

  // Clean expired document images weekly
  cron.schedule('0 3 * * 0', cleanExpiredDocuments);

  console.log('Scheduler initialized');
};

const processNotifications = async () => {
  try {
    const pending = await models.Notification.findAll({
      where: {
        status: 'PENDING',
        [Op.or]: [
          { next_attempt: null },
          { next_attempt: { [Op.lte]: new Date() } }
        ],
        attempts: { [Op.lt]: 3 }
      },
      limit: 50
    });

    for (const notif of pending) {
      try {
        if (notif.type === 'EMAIL') {
          await emailService.sendEmail({
            to: notif.recipient,
            subject: notif.subject,
            html: notif.message
          });
        } else if (notif.type === 'SMS') {
          await smsService.sendSMS(notif.recipient, notif.message);
        }

        await notif.update({ status: 'SENT', sent_at: new Date() });
      } catch (err) {
        const nextAttempt = new Date(Date.now() + notif.attempts * 5 * 60000);
        await notif.update({
          attempts: notif.attempts + 1,
          next_attempt: nextAttempt,
          response: err.message,
          status: notif.attempts >= 2 ? 'FAILED' : 'PENDING'
        });
      }
    }
  } catch (_) {}
};

const generateDailyStats = async () => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [citizenCount, reportCount, surveyCount] = await Promise.all([
      models.Citizen.count({ where: { created_at: { [Op.gte]: today } } }),
      models.Report.count({ where: { created_at: { [Op.gte]: today } } }),
      models.SurveyResponse.count({ where: { created_at: { [Op.gte]: today } } })
    ]);

    console.log(`Daily stats - Citizens: ${citizenCount}, Reports: ${reportCount}, Surveys: ${surveyCount}`);
  } catch (_) {}
};

const sendMobilizationReminders = async () => {
  try {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const dayAfter = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const upcoming = await models.Mobilization.findAll({
      where: {
        mobilization_date: { [Op.between]: [tomorrow, dayAfter] },
        status: { [Op.in]: ['APPROVED', 'ACTIVE'] }
      }
    });

    for (const mob of upcoming) {
      const attendees = await models.MobilizationAttendance.findAll({
        where: { mobilization_id: mob.id, confirmation_type: 'CONFIRMED' },
        include: [{ model: models.Citizen, attributes: ['phone', 'email'] }]
      });

      for (const att of attendees) {
        if (att.Citizen && att.Citizen.phone) {
          await models.Notification.create({
            type: 'SMS',
            subject: 'Recordatorio de movilizacion',
            message: `Recordatorio: "${mob.title}" es manana. Confirma tu asistencia!`,
            recipient: att.Citizen.phone,
            citizen_id: att.citizen_id
          });
        }
      }
    }
  } catch (_) {}
};

const cleanExpiredDocuments = async () => {
  try {
    await models.DocumentImage.destroy({
      where: {
        expires_at: { [Op.lt]: new Date() }
      }
    });
  } catch (_) {}
};

module.exports = { init };
