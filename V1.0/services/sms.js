let twilioClient = null;

const getClient = () => {
  if (!twilioClient) {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
};

const sendSMS = async (to, body) => {
  const client = getClient();
  const message = await client.messages.create({
    body,
    from: process.env.TWILIO_PHONE_NUMBER,
    to
  });
  return message;
};

const sendReportStatusSMS = async (phone, reportId, newStatus) => {
  const statusMap = {
    'CREATED': 'creado',
    'SENT': 'enviado a la institucion',
    'IN_PROGRESS': 'en proceso',
    'RESOLVED': 'resuelto',
    'REJECTED': 'rechazado'
  };
  const body = `Registro Ciudadano RD: Tu reporte #${reportId.slice(0, 8)} ha sido ${statusMap[newStatus] || newStatus}. Ingresa a la plataforma para mas detalles.`;
  return sendSMS(phone, body);
};

const sendMobilizationReminder = async (phone, mobilizationTitle, date) => {
  const body = `Registro Ciudadano RD: Recordatorio - La movilizacion "${mobilizationTitle}" es el ${date}. No olvides confirmar tu asistencia!`;
  return sendSMS(phone, body);
};

const send2FACode = async (phone, code) => {
  const body = `Registro Ciudadano RD: Tu codigo de verificacion es: ${code}. Expira en 5 minutos.`;
  return sendSMS(phone, body);
};

module.exports = { sendSMS, sendReportStatusSMS, sendMobilizationReminder, send2FACode };
