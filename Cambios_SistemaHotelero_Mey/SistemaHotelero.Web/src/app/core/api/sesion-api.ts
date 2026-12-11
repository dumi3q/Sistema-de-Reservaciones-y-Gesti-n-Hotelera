import { Injectable, signal } from '@angular/core';

interface Sesion {
  token: string;
  refreshToken: string;
  expiraUtc: string;
  nombreUsuario: string;
  esAdministrador: boolean;
}

class ErrorApi extends Error {
  constructor(
    readonly status: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

@Injectable({ providedIn: 'root' })
export class SesionApi {
  private readonly storageKey = 'hotelhub.sesion';
  private readonly estado = signal<Sesion | null>(this.restaurar());
  private renovacion: Promise<Sesion> | null = null;
  readonly sesion = this.estado.asReadonly();

  async login(nombreUsuario: string, contrasena: string) {
    const sesion = await this.enviar<Sesion>(
      'Auth/login',
      this.post({ nombreUsuario, contrasena }),
    );
    this.guardar(sesion);
    return sesion;
  }

  registrar(datos: {
    nombres: string;
    apellidos: string;
    nombreUsuario: string;
    email: string;
    contrasena: string;
  }) {
    return this.enviar('Auth/registro', this.post(datos));
  }

  async logout() {
    const sesion = this.estado();
    try {
      if (sesion) {
        await this.enviar('Auth/logout', this.post({ refreshToken: sesion.refreshToken }));
      }
    } finally {
      this.guardar(null);
    }
  }

  async consultar<T>(ruta: string, opciones?: RequestInit): Promise<T> {
    const sesion = this.estado();
    if (!sesion) {
      throw new ErrorApi(401, 'Iniciá sesión para continuar.');
    }
    const vigente =
      Date.parse(sesion.expiraUtc) <= Date.now() ? await this.renovar(sesion) : sesion;
    try {
      return await this.enviar<T>(ruta, opciones, vigente.token);
    } catch (error) {
      if (!(error instanceof ErrorApi) || error.status !== 401) throw error;
      const nueva = await this.renovar(vigente);
      return this.enviar<T>(ruta, opciones, nueva.token);
    }
  }

  post(datos?: object): RequestInit {
    return {
      method: 'POST',
      ...(datos && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      }),
    };
  }

  private renovar(anterior: Sesion): Promise<Sesion> {
    const actual = this.estado();
    if (!actual) return Promise.reject(new ErrorApi(401, 'Iniciá sesión para continuar.'));
    if (actual !== anterior) return Promise.resolve(actual);
    if (!this.renovacion) {
      this.renovacion = this.enviar<Sesion>(
        'Auth/refresh',
        this.post({ refreshToken: actual.refreshToken }),
      )
        .then((nueva) => {
          if (this.estado() !== actual) throw new ErrorApi(401, 'La sesión cambió.');
          this.guardar(nueva);
          return nueva;
        })
        .catch((error: unknown) => {
          if (error instanceof ErrorApi && error.status === 401 && this.estado() === actual)
            this.guardar(null);
          throw error;
        })
        .finally(() => {
          this.renovacion = null;
        });
    }
    return this.renovacion;
  }

  private async enviar<T>(ruta: string, opciones?: RequestInit, token?: string): Promise<T> {
    const headers = new Headers(opciones?.headers);
    if (token) headers.set('Authorization', 'Bearer ' + token);
    let respuesta: Response;
    try {
      respuesta = await fetch('/api/' + ruta, { ...opciones, headers, cache: 'no-store' });
    } catch {
      throw new ErrorApi(0, 'No se pudo conectar con la API del hotel.');
    }
    if (!respuesta.ok) {
      const detalle = await respuesta.json().catch(() => null);
      const mensaje =
        detalle?.mensaje ??
        detalle?.title ??
        (respuesta.status === 403
          ? 'Tu usuario no tiene permiso para esta operación.'
          : 'Error de la API.');
      throw new ErrorApi(respuesta.status, mensaje);
    }
    return respuesta.status === 204 ? (undefined as T) : respuesta.json();
  }

  private restaurar(): Sesion | null {
    try {
      return JSON.parse(
        globalThis.sessionStorage.getItem(this.storageKey) ?? 'null',
      ) as Sesion | null;
    } catch {
      return null;
    }
  }

  private guardar(sesion: Sesion | null) {
    this.estado.set(sesion);
    if (sesion) globalThis.sessionStorage.setItem(this.storageKey, JSON.stringify(sesion));
    else globalThis.sessionStorage.removeItem(this.storageKey);
  }
}
