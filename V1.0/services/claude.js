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

/**
 * chatbotResponseV2 - Asistente con Tool Use para administradores.
 * Tools disponibles:
 *   - read_code_files(paths): lee archivos del repo (solo admin)
 *   - query_database(sql, description): SELECT-only sobre la DB
 *
 * Para usuarios no-admin, solo se expone query_database.
 */
const chatbotResponseV2 = async (conversationHistory, user, db) => {
  const fs = require('fs');
  const path = require('path');
  const { QueryTypes } = require('sequelize');

  const isAdmin = user && (user.role === 'SUPERADMIN' || user.role === 'ADMIN');
  const anthropic = getClient();

  const tools = [
    {
      name: 'query_database',
      description: 'Ejecuta una consulta SELECT read-only sobre la base de datos. Solo SELECT permitido. Usa para responder preguntas sobre datos (cuantos ciudadanos, top provincias, etc).',
      input_schema: {
        type: 'object',
        properties: {
          sql: { type: 'string', description: 'Query SELECT (sin punto y coma final)' },
          description: { type: 'string', description: 'Que mide esta query (1 frase)' }
        },
        required: ['sql', 'description']
      }
    }
  ];

  if (isAdmin) {
    tools.push({
      name: 'read_code_files',
      description: 'Lee uno o varios archivos del codigo fuente del repo. Usa para responder preguntas sobre como funciona el sistema. Solo paths permitidos: routes/, models/, services/, middleware/, utils/.',
      input_schema: {
        type: 'object',
        properties: {
          paths: {
            type: 'array',
            items: { type: 'string' },
            description: 'Array de paths relativos al directorio V1.0 (ej: ["routes/citizens.js", "models/Citizen.js"])'
          }
        },
        required: ['paths']
      }
    });
  }

  const system = isAdmin
    ? `Eres el asistente de Algo Diferente para administradores. Tienes 2 herramientas:
- read_code_files: lee archivos del repo cuando preguntan COMO funciona algo
- query_database: ejecuta SELECT cuando preguntan POR DATOS

Reglas:
- Cuando pidan datos, genera SQL SELECT preciso (usa LIKE, JOIN, GROUP BY segun necesario).
- Cuando pidan codigo, lee 1-3 archivos relevantes y explica brevemente.
- Tablas principales: citizens, surveys, survey_responses, mobilizations, partners, landing_pages, biometric_verifications, members, admin_users.
- Responde siempre en espanol, claro y conciso.
- Nunca expongas password_hash, tokens, ni datos sensibles.`
    : `Eres el asistente de Algo Diferente. Puedes ejecutar consultas SELECT sobre los datos publicos via query_database. Responde en espanol.`;

  const ALLOWED_PATH_PREFIXES = ['routes/', 'models/', 'services/', 'middleware/', 'utils/'];
  const FORBIDDEN_PATTERNS = [/\.env/, /password/i, /secret/i];
  const REPO_ROOT = path.join(__dirname, '..');
  const MAX_FILE_SIZE = parseInt(process.env.CHATBOT_CODE_MAX_FILE_SIZE_BYTES || '102400', 10);

  const readCodeFiles = (paths) => {
    const out = [];
    for (const p of (paths || []).slice(0, 5)) {
      const norm = String(p).replace(/\\/g, '/').replace(/^\.\/|^\//, '');
      if (!ALLOWED_PATH_PREFIXES.some(pre => norm.startsWith(pre))) {
        out.push('// File: ' + p + '\n// ERROR: path no permitido\n');
        continue;
      }
      if (FORBIDDEN_PATTERNS.some(rx => rx.test(norm))) {
        out.push('// File: ' + p + '\n// ERROR: path bloqueado\n');
        continue;
      }
      const abs = path.join(REPO_ROOT, norm);
      if (!abs.startsWith(REPO_ROOT)) {
        out.push('// File: ' + p + '\n// ERROR: path traversal bloqueado\n');
        continue;
      }
      try {
        const stat = fs.statSync(abs);
        if (stat.size > MAX_FILE_SIZE) {
          out.push('// File: ' + p + '\n// ERROR: archivo demasiado grande\n');
          continue;
        }
        const content = fs.readFileSync(abs, 'utf8');
        out.push('// File: ' + norm + '\n' + content);
      } catch (e) {
        out.push('// File: ' + p + '\n// ERROR: ' + e.message + '\n');
      }
    }
    return out.join('\n\n');
  };

  const SQL_FORBIDDEN = /\b(UPDATE|DELETE|DROP|ALTER|INSERT|TRUNCATE|CREATE|GRANT|REVOKE|EXEC|CALL)\b/i;
  const SENSITIVE_COLUMNS = /\b(password_hash|password|secret|token|api_key|private_key)\b/i;

  const queryDatabase = async (sql) => {
    if (!sql || typeof sql !== 'string') return { error: 'SQL vacio' };
    const trimmed = sql.trim().replace(/;+\s*$/, '');
    if (!/^SELECT\b/i.test(trimmed) && !/^WITH\b/i.test(trimmed)) {
      return { error: 'Solo SELECT (o WITH...SELECT) permitido' };
    }
    if (SQL_FORBIDDEN.test(trimmed)) return { error: 'Operacion no permitida' };
    if (SENSITIVE_COLUMNS.test(trimmed)) return { error: 'Columnas sensibles bloqueadas' };
    let finalSql = trimmed;
    if (!isAdmin) {
      if (/\badmin_users\b/i.test(trimmed)) return { error: 'Tabla no permitida para tu rol' };
      if (!/\bLIMIT\b/i.test(trimmed)) finalSql = trimmed + ' LIMIT 100';
    } else if (!/\bLIMIT\b/i.test(trimmed)) {
      finalSql = trimmed + ' LIMIT 500';
    }
    try {
      const rows = await db.sequelize.query(finalSql, { type: QueryTypes.SELECT });
      return { rows: rows.slice(0, 500), row_count: rows.length, sql_executed: finalSql };
    } catch (e) {
      return { error: 'SQL error: ' + e.message };
    }
  };

  const messages = conversationHistory.map(m => ({ role: m.role, content: m.content }));
  const toolsUsed = [];
  let finalText = '';

  for (let iter = 0; iter < 6; iter++) {
    const resp = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system,
      tools,
      messages
    });

    if (resp.stop_reason === 'tool_use') {
      messages.push({ role: 'assistant', content: resp.content });
      const toolResults = [];
      for (const block of resp.content) {
        if (block.type !== 'tool_use') continue;
        toolsUsed.push({ name: block.name, input: block.input });
        let result;
        if (block.name === 'read_code_files') result = readCodeFiles(block.input.paths || []);
        else if (block.name === 'query_database') result = await queryDatabase(block.input.sql);
        else result = { error: 'Tool desconocida' };
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: typeof result === 'string' ? result : JSON.stringify(result).slice(0, 8000)
        });
      }
      messages.push({ role: 'user', content: toolResults });
      continue;
    }

    finalText = resp.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    break;
  }

  return { response: finalText || '(sin respuesta)', tools_used: toolsUsed };
};

module.exports = {
  chat,
  analyzeSurveyResponses,
  analyzeReports,
  chatbotResponse,
  chatbotResponseV2,
  classifyReport,
  evaluateMobilization
};
