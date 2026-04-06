/**
 * Almacenamiento cifrado del JWT en el dispositivo via Capacitor Preferences.
 *
 * En iOS Preferences usa Keychain (cifrado por hardware).
 * En Android usa EncryptedSharedPreferences cuando esta disponible.
 * En el browser (dev) cae en localStorage como fallback.
 *
 * Reemplaza el localStorage plano que tenia la version original.
 */
import { Preferences } from '@capacitor/preferences';

const TOKEN_KEY = 'algodiferente.jwt';
const TOKEN_EXPIRY_KEY = 'algodiferente.jwt_expires_at';

export async function saveToken(token: string, expiresInSec?: number): Promise<void> {
  await Preferences.set({ key: TOKEN_KEY, value: token });
  if (expiresInSec) {
    const expiresAt = Date.now() + expiresInSec * 1000;
    await Preferences.set({ key: TOKEN_EXPIRY_KEY, value: String(expiresAt) });
  }
}

export async function getToken(): Promise<string | null> {
  const { value } = await Preferences.get({ key: TOKEN_KEY });
  if (!value) return null;

  const { value: expiry } = await Preferences.get({ key: TOKEN_EXPIRY_KEY });
  if (expiry && Date.now() > parseInt(expiry, 10)) {
    await clearToken();
    return null;
  }
  return value;
}

export async function clearToken(): Promise<void> {
  await Preferences.remove({ key: TOKEN_KEY });
  await Preferences.remove({ key: TOKEN_EXPIRY_KEY });
}
