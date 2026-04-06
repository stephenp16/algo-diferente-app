/**
 * Punto de entrada del services layer del movil.
 */
import * as api from './api';
import { toast } from './toast';
import * as tokenStore from './tokenStore';

export { api, toast, tokenStore };

export default {
  api,
  toast,
  tokenStore,
};
