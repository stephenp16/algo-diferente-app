/**
 * Helpers de formularios para mostrar errores 422 del backend en estilo Bootstrap.
 *
 * Cambio respecto a la version PED original:
 *   - Ya no depende del services layer global ni de toastr.
 *   - submitForm fue removido (las views ahora usan api.ts directamente).
 *   - Solo expone displayFormErrors / clearErrors / areFieldsError, que son lo unico
 *     que las views necesitaban en realidad.
 */
import type { AxiosError } from 'axios';
import { toast } from '@/services/toast';

export interface ApiFieldErrors {
  [field: string]: string[];
}

export default class FormHelpers {
  static displayFormErrors(form: HTMLFormElement, errors: ApiFieldErrors) {
    for (const field in errors) {
      if (errors[field] === undefined) continue;
      const fieldErrors = errors[field];
      const wrapper = form.querySelector('.invalid-feedback[data-field=' + field + ']');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const input = (form as any)[field] as HTMLInputElement | undefined;
      input?.classList?.add('is-invalid');
      if (!wrapper) continue;
      wrapper.innerHTML = '';
      for (const error of fieldErrors) {
        wrapper.insertAdjacentHTML('beforeend', `<p class="text-danger">${error}</p>`);
      }
    }
  }

  static clearErrors(form: HTMLFormElement) {
    form.classList.remove('was-validated');
    form.querySelectorAll('.is-invalid').forEach((f) => f.classList.remove('is-invalid'));
    form.querySelectorAll('.invalid-feedback').forEach((w) => (w.innerHTML = ''));
  }

  static handleAxiosError(form: HTMLFormElement, err: AxiosError) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (err.response && (err.response.data as any)) || null;
    if (data && data.errors && this.areFieldsError(form, data.errors)) {
      form.classList.add('was-validated');
      this.displayFormErrors(form, data.errors);
    } else if (data && data.message) {
      form.classList.remove('was-validated');
      toast.error(data.message);
    } else {
      form.classList.remove('was-validated');
      toast.error(
        'Hubo un error al procesar su solicitud. Por favor recargue la pagina e intente de nuevo. ' +
          'Si el problema persiste contacte con el administrador.'
      );
    }
  }

  static areFieldsError(form: HTMLFormElement, errors: ApiFieldErrors) {
    for (const field in errors) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((form as any)[field] !== undefined) return true;
    }
    return false;
  }
}
