const nodemailer = require('nodemailer');

let transporter = null;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      }
    });
  }
  return transporter;
};

const sendEmail = async ({ to, subject, html, text, attachments }) => {
  const mail = getTransporter();
  const info = await mail.sendMail({
    from: `"${process.env.APP_NAME}" <${process.env.SMTP_FROM}>`,
    to,
    subject,
    html,
    text,
    attachments
  });
  return info;
};

const sendReportNotification = async (institution, report) => {
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
      <h2 style="color:#1a56db;">Nuevo Reporte Ciudadano</h2>
      <p>Se ha recibido un nuevo reporte que requiere su atencion:</p>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">Categoria</td><td style="padding:8px;border:1px solid #ddd;">${report.category}</td></tr>
        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">Prioridad</td><td style="padding:8px;border:1px solid #ddd;">${report.priority}</td></tr>
        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">Provincia</td><td style="padding:8px;border:1px solid #ddd;">${report.province}</td></tr>
        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">Descripcion</td><td style="padding:8px;border:1px solid #ddd;">${report.description}</td></tr>
      </table>
      <p style="margin-top:20px;">Ingrese al dashboard para mas detalles y seguimiento.</p>
      <a href="${process.env.APP_URL}" style="display:inline-block;padding:10px 20px;background:#1a56db;color:white;text-decoration:none;border-radius:5px;">Ver Dashboard</a>
    </div>
  `;

  return sendEmail({
    to: institution.reports_email || institution.main_email,
    subject: `[${report.priority}] Nuevo Reporte: ${report.category} - ${report.province}`,
    html
  });
};

const sendWelcomeEmail = async (citizen) => {
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
      <h2 style="color:#1a56db;">Bienvenido a Registro Ciudadano RD</h2>
      <p>Hola ${citizen.full_name},</p>
      <p>Tu registro ha sido completado exitosamente. Ahora puedes:</p>
      <ul>
        <li>Responder encuestas ciudadanas</li>
        <li>Reportar problemas en tu comunidad</li>
        <li>Participar en movilizaciones</li>
      </ul>
      <a href="${process.env.APP_URL}" style="display:inline-block;padding:10px 20px;background:#1a56db;color:white;text-decoration:none;border-radius:5px;">Ir a la Plataforma</a>
    </div>
  `;

  return sendEmail({
    to: citizen.email,
    subject: 'Bienvenido a Registro Ciudadano RD',
    html
  });
};

module.exports = { sendEmail, sendReportNotification, sendWelcomeEmail };
