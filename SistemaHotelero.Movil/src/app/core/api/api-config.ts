import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { deploymentApiUrl } from '../../../../../ContratosFrontend/deployment-config';
import { environment } from '../../../environments/environment';

/** Android requiere una dirección HTTPS accesible; el navegador usa el proxy de desarrollo. */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => deploymentApiUrl(Capacitor.isNativePlatform() ? environment.nativeApiUrl : environment.apiBaseUrl),
});
