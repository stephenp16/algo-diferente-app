/**
 * Reemplazo de toastr (deprecated, sin mantenimiento desde 2017) por IonToast nativo.
 *
 * Tres niveles: success, error, warning.
 */
import { toastController } from '@ionic/vue';

type ToastLevel = 'success' | 'error' | 'warning' | 'info';

const COLORS: Record<ToastLevel, string> = {
  success: 'success',
  error: 'danger',
  warning: 'warning',
  info: 'medium',
};

export async function showToast(message: string, level: ToastLevel = 'info', durationMs = 3500) {
  const t = await toastController.create({
    message,
    duration: durationMs,
    color: COLORS[level],
    position: 'bottom',
    buttons: [{ text: 'Cerrar', role: 'cancel' }],
  });
  await t.present();
}

export const toast = {
  success: (m: string) => showToast(m, 'success'),
  error: (m: string) => showToast(m, 'error', 5000),
  warning: (m: string) => showToast(m, 'warning'),
  info: (m: string) => showToast(m, 'info'),
};
