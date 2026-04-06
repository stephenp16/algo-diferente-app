/**
 * Cliente HTTP del movil contra el backend Algo Diferente.
 *
 * Cambios criticos vs version PED original:
 *   - Bug del header `Authorization: 'Bearer ' + VITE_BACKEND_URL` ELIMINADO.
 *   - JWT real almacenado cifrado via Capacitor Preferences (no localStorage plano).
 *   - Interceptor de respuesta maneja 401 limpiando el token.
 *   - El movil NUNCA llama directo al padron-api: usa /api/padron/* del backend
 *     Algo Diferente, donde el HMAC secret vive server-side. Cero riesgo de leak.
 *   - Validacion de cedula client-side via padron-sdk/cedula (single source of truth,
 *     subpath import para que no jale axios/PadronClient al bundle).
 */
import axios, { AxiosError, AxiosInstance, AxiosResponse } from 'axios';
import { getToken, clearToken } from './tokenStore';
import type { Citizen, MemberRegisterPayload, MemberRegisterResponse } from './types';

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - subpath export del SDK (sin tipos)
import { validateCedula, normalizeCedula } from 'padron-sdk/cedula';

const BACKEND_URL =
  (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_ALGODIFERENTE_API_URL ||
  'http://localhost:3000/api';

const TIMEOUT_MS = parseInt(
  (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_API_TIMEOUT_MS || '10000',
  10
);

// ---------- Cliente axios ----------
const http: AxiosInstance = axios.create({
  baseURL: BACKEND_URL,
  timeout: TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Client-Platform': 'mobile_app',
    'X-Client-App': 'do_org_ped.algodiferente',
  },
});

// Inyectar token en cada request
http.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Limpiar token en 401
http.interceptors.response.use(
  (resp) => resp,
  async (error: AxiosError) => {
    if (error.response && error.response.status === 401) {
      await clearToken();
    }
    return Promise.reject(error);
  }
);

// ---------- API publica ----------

export const cedula = {
  validate: validateCedula,
  normalize: normalizeCedula,
};

/**
 * Lookup de cedula en el padron via proxy del backend.
 * NUNCA llama directo al padron-api desde el cliente.
 */
export async function getCitizenByDni(dni: string): Promise<Citizen> {
  const v = validateCedula(dni);
  if (!v.valid) {
    const err = new Error(v.error || 'Cedula invalida');
    (err as Error & { code?: string }).code = 'INVALID_CEDULA';
    throw err;
  }
  const resp: AxiosResponse<Citizen> = await http.get(`/padron/citizens/${normalizeCedula(dni)}`);
  return resp.data;
}

/**
 * Registrar afiliado.
 */
export async function registerMember(
  payload: MemberRegisterPayload
): Promise<MemberRegisterResponse> {
  const resp: AxiosResponse<MemberRegisterResponse> = await http.post('/members', payload);
  return resp.data;
}

/**
 * Cancelar afiliacion (baja). Verifica con phone_number.
 */
export async function unregisterMember(dni: string, phoneNumber: string, reason?: string): Promise<void> {
  const v = validateCedula(dni);
  if (!v.valid) throw new Error(v.error || 'Cedula invalida');
  await http.delete(`/members/${encodeURIComponent(v.formatted || dni)}`, {
    data: { phone_number: phoneNumber, reason },
  });
}

/**
 * Verifica si una cedula ya esta registrada.
 */
export async function memberExists(dni: string): Promise<{ exists: boolean; active: boolean }> {
  const v = validateCedula(dni);
  if (!v.valid) return { exists: false, active: false };
  const resp = await http.get(`/members/${encodeURIComponent(v.formatted || dni)}/exists`);
  return resp.data;
}

export { http as algoDiferenteApi };

export default {
  getCitizenByDni,
  registerMember,
  unregisterMember,
  memberExists,
  cedula,
};
