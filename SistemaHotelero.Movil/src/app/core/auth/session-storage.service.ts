import { Injectable } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

import { validSession } from '../../../../../ContratosFrontend/api-error';
import type { StoredSession } from '../../../../../ContratosFrontend/auth.models';

/** Contrato mínimo con el almacenamiento cifrado de Android. */
interface NativeSessionStorage {
  leer(): Promise<{ value: string | null }>;
  guardar(options: { value: string }): Promise<void>;
  eliminar(): Promise<void>;
}
const nativeStorage = registerPlugin<NativeSessionStorage>('HotelSessionStorage');

/** Android usa Keystore; la vista de navegador guarda la sesión solo en memoria. */
@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  private memory: StoredSession | null = null;

  /** Descifra la sesión en el dispositivo y valida su estructura antes de restaurarla. */
  async read(): Promise<StoredSession | null> {
    if (!Capacitor.isNativePlatform()) return this.memory;
    try {
      const raw = await nativeStorage.leer();
      const value: unknown = JSON.parse(raw.value ?? 'null');
      return validSession(value) ? value : null;
    } catch {
      return null;
    }
  }

  /** Entrega los tokens al plugin nativo; nunca los escribe en almacenamiento web plano. */
  async write(value: StoredSession): Promise<void> {
    if (Capacitor.isNativePlatform()) await nativeStorage.guardar({ value: JSON.stringify(value) });
    else this.memory = value;
  }

  /** Elimina la sesión cifrada o la copia temporal de la vista previa. */
  async clear(): Promise<void> {
    this.memory = null;
    if (Capacitor.isNativePlatform()) await nativeStorage.eliminar();
  }
}
