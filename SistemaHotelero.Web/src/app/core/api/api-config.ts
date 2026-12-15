import { InjectionToken } from '@angular/core';
import { deploymentApiUrl } from '../../../../../ContratosFrontend/deployment-config';

/** Usa el proxy en desarrollo y la URL pública configurada antes de iniciar Angular. */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => deploymentApiUrl('/api'),
});
