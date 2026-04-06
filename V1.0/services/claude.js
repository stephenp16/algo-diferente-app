const Anthropic = require('@anthropic-ai/sdk');

let client = null;

const getClient = () => {
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
};

const chat = async (messages, systemPrompt = null) => {
  const anthropic = getClient();

  const params = {
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    messages: messages.map(m => ({
      role: m.role,
      content: m.content
    }))
  };

  if (systemPrompt) {
    params.system = systemPrompt;
  }

  const response = await anthropic.messages.create(params);
  return response.content[0].text;
};

const analyzeSurveyResponses = async (surveyTitle, responses) => {
  const system = `Eres un analista de datos experto. Analiza las respuestas de encuestas ciudadanas de Republica Dominicana. Responde siempre en espanol.`;
  const message = `Analiza las siguientes respuestas de la encuesta "${surveyTitle}":\n\n${JSON.stringify(responses, null, 2)}\n\nProporciona:\n1. Resumen ejecutivo\n2. Tendencias principales\n3. Segmentacion demografica\n4. Recomendaciones`;

  return chat([{ role: 'user', content: message }], system);
};

const analyzeReports = async (reports) => {
  const system = `Eres un analista urbano experto. Analiza reportes ciudadanos sobre problemas comunitarios en Republica Dominicana. Responde siempre en espanol.`;
  const message = `Analiza los siguientes reportes ciudadanos:\n\n${JSON.stringify(reports, null, 2)}\n\nProporciona:\n1. Patrones identificados\n2. Zonas criticas\n3. Prioridades sugeridas\n4. Recomendaciones para instituciones`;

  return chat([{ role: 'user', content: message }], system);
};

const chatbotResponse = async (conversationHistory, knowledgeBase = '') => {
  const system = `Eres el asistente virtual de la plataforma Registro Ciudadano RD. Ayudas a los ciudadanos con:
- Registro en la plataforma
- Crear reportes de problemas comunitarios
- Responder encuestas
- Informacion sobre movilizaciones
- Soporte tecnico

Responde siempre en espanol, de forma clara y amigable. Si no puedes resolver algo, sugiere escalar a un agente humano.

${knowledgeBase ? 'Base de conocimiento:\n' + knowledgeBase : ''}`;

  return chat(conversationHistory, system);
};

const classifyReport = async (description) => {
  const system = `Clasifica reportes ciudadanos. Responde SOLO con un JSON valido con los campos: category, subcategory, priority (BAJA/NORMAL/ALTA/URGENTE), suggested_institution.`;
  const message = `Clasifica este reporte: "${description}"`;

  const response = await chat([{ role: 'user', content: message }], system);
  try {
    return JSON.parse(response);
  } catch {
    return { category: 'other', subcategory: '', priority: 'NORMAL', suggested_institution: '' };
  }
};

const evaluateMobilization = async (mobilization) => {
  const system = `Evaluas solicitudes de movilizaciones ciudadanas. Responde SOLO con JSON valido con campos: cause_clarity_score (1-10), legality_score (1-10), documentation_score (1-10), fraud_risk_score (1-10), recommendation (APROBAR/RECHAZAR/REVISAR), reasoning.`;
  const message = `Evalua esta movilizacion:\nTitulo: ${mobilization.title}\nDescripcion: ${mobilization.description}\nCategoria: ${mobilization.cause_category}\nFecha: ${mobilization.mobilization_date}\nMeta asistencia: ${mobilization.attendance_goal}`;

  const response = await chat([{ role: 'user', content: message }], system);
  try {
    return JSON.parse(response);
  } catch {
    return { cause_clarity_score: 5, legality_score: 5, documentation_score: 5, fraud_risk_score: 5, recommendation: 'REVISAR', reasoning: 'Requiere revision manual' };
  }
};

module.exports = {
  chat,
  analyzeSurveyResponses,
  analyzeReports,
  chatbotResponse,
  classifyReport,
  evaluateMobilization
};
