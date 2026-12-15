import { Injectable } from '@angular/core';

import type { StoredSession } from '../../../../../ContratosFrontend/auth.models';
import { validSession } from '../../../../../ContratosFrontend/api-error';

/** Conserva la sesión de esta pestaña; una política CSP será necesaria antes de publicar la SPA. */
@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  private readonly key = 'hotelhub.auth.v1';

  /** Restaura solo estructuras válidas y descarta contenido antiguo o corrupto. */
  async read(): Promise<StoredSession | null> {
    try {
      const value: unknown = JSON.parse(sessionStorage.getItem(this.key) ?? 'null');
      return validSession(value) ? value : null;
    } catch {
      return null;
    }
  }

  /** Guarda tokens de sesión, nunca la contraseña de acceso. */
  async write(value: StoredSession): Promise<void> {
    sessionStorage.setItem(this.key, JSON.stringify(value));
  }

  /** Retira los tokens al cerrar sesión o al ser rechazados por el servidor. */
  async clear(): Promise<void> {
    sessionStorage.removeItem(this.key);
  }
}
