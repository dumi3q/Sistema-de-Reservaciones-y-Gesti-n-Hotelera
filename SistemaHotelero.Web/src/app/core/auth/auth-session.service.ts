import { EmailVerificationRequired } from '../../../../../ContratosFrontend/verificacion-correo';
import { HttpBackend, HttpClient, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type {
  ApiEnvelope,
  AuthTokens,
  RegisterGuest,
  StoredSession,
  UpdateProfile,
  UserProfile,
} from '../../../../../ContratosFrontend/auth.models';
import { apiFailure, ApiFailure, validSession } from '../../../../../ContratosFrontend/api-error';
import { apiTransportHeaders } from '../../../../../ContratosFrontend/api-transport';
import { API_BASE_URL } from '../api/api-config';
import { SessionStorageService } from './session-storage.service';

/** Administra identidad real, renovación única y perfil; nunca guarda contraseñas. */
@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  // Este cliente evita el interceptor de renovación, pero conserva las cabeceras de transporte.
  private readonly backend = inject(HttpBackend);
  private readonly http = new HttpClient({
    handle: (request) =>
      this.backend.handle(request.clone({ setHeaders: apiTransportHeaders(this.base) })),
  });
  private readonly base = inject(API_BASE_URL).replace(/\/$/, '');
  private readonly storage = inject(SessionStorageService);
  private readonly tokens = signal<AuthTokens | null>(null);
  readonly profile = signal<UserProfile | null>(null);
  readonly authenticated = computed(() => this.profile() !== null);
  readonly fullName = computed(() =>
    [this.profile()?.nombres, this.profile()?.apellidos].filter(Boolean).join(' '),
  );
  readonly administrator = computed(
    () => this.profile()?.roles.some((role) => role.toUpperCase() === 'ADMINISTRADOR') ?? false,
  );
  readonly staff = computed(
    () =>
      this.administrator() ||
      (this.profile()?.permisos.some(
        (code) =>
          ![
            'HABITACIONES.LEER',
            'PERFIL.PROPIO',
            'PEDIDOS.PROPIOS',
            'RESERVACIONES.PROPIAS',
            'SOLICITUDES.PROPIAS',
          ].includes(code.toUpperCase()),
      ) ??
        false),
  );
  /** El acceso conduce a una tarea permitida para el perfil, sin enviar trabajadores a pantallas ajenas. */
  readonly home = computed(() => {
    if (!this.staff()) return '/visitar/mi-perfil';
    if (this.administrator() || this.can('ESTADIAS.GESTIONAR')) return '/explorar/inicio';
    if (this.can('PEDIDOS.GESTIONAR')) return '/explorar/restaurante';
    if (this.can('SOLICITUDES.ATENDER') || this.can('SOLICITUDES.GESTIONAR'))
      return '/explorar/solicitudes';
    return '/explorar/mi-perfil';
  });

  private restoration: Promise<void> | null = null;
  private renewal: Promise<AuthTokens> | null = null;
  private generation = 0;
  private storageQueue: Promise<void> = Promise.resolve();

  /** Restaura una única vez; una caída de red conserva la sesión cifrada del dispositivo. */
  restore(): Promise<void> {
    this.restoration ??= this.restoreStored();
    return this.restoration;
  }

  /** Comprueba permisos del perfil; el servidor vuelve a autorizarlos en cada operación. */
  can(permission: string): boolean {
    return (
      this.administrator() ||
      (this.profile()?.permisos.some((code) => code.toUpperCase() === permission.toUpperCase()) ??
        false)
    );
  }

  /** Inicia sesión y consulta el perfil antes de permitir entrar a una zona privada. */
  async login(nombreUsuario: string, contrasena: string): Promise<UserProfile> {
    if (!this.base)
      throw new ApiFailure(0, 'Configura la dirección HTTPS de la API para este dispositivo.');
    const generation = ++this.generation;
    try {
      const tokens = await firstValueFrom(
        this.http.post<AuthTokens>(this.base + '/Auth/login', { nombreUsuario, contrasena }),
      );
      const profile = await firstValueFrom(
        this.http.get<UserProfile>(this.base + '/Auth/perfil', {
          headers: this.headers(tokens.token),
        }),
      );
      if (generation !== this.generation)
        throw new ApiFailure(401, 'La sesión cambió durante el acceso.');
      await this.store({ tokens, profile }, generation);
      if (generation !== this.generation)
        throw new ApiFailure(401, 'La sesión cambió durante el acceso.');
      this.tokens.set(tokens);
      this.profile.set(profile);
      return profile;
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Crea un huésped con el contrato del servidor y después abre su sesión real. */
  async register(data: RegisterGuest): Promise<UserProfile> {
    try {
      const result = await firstValueFrom(
        this.http.post<{ verificacionRequerida?: boolean; email?: string; mensaje?: string }>(
          this.base + '/Auth/registro',
          data,
        ),
      );
      if (result?.verificacionRequerida) {
        throw new EmailVerificationRequired(
          result.email ?? data.email,
          result.mensaje ?? 'Verificá tu correo para iniciar sesión.',
        );
      }
      return await this.login(data.nombreUsuario, data.contrasena);
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Consume un código de un solo uso sin abrir una sesión automáticamente. */
  async verifyEmail(email: string, codigo: string): Promise<void> {
    try {
      await firstValueFrom(this.http.post(this.base + '/Auth/VerificarCorreo', { email, codigo }));
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Solicita un nuevo código; el servidor controla el plazo y los intentos. */
  async resendVerification(email: string): Promise<void> {
    try {
      await firstValueFrom(this.http.post(this.base + '/Auth/ReenviarVerificacion', { email }));
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Devuelve un access token vigente y agrupa peticiones concurrentes de renovación. */
  async accessToken(force = false): Promise<string> {
    const current = this.tokens();
    if (!current) throw new ApiFailure(401, 'Inicia sesión para continuar.');
    if (!force && Date.parse(current.expiraUtc) > Date.now() + 30000) return current.token;
    this.renewal ??= this.refresh(current).finally(() => {
      this.renewal = null;
    });
    return (await this.renewal).token;
  }

  /** Actualiza únicamente los campos personales del usuario identificado por el token. */
  async saveProfile(data: UpdateProfile): Promise<UserProfile> {
    const generation = this.generation;
    try {
      const result = await this.ownRequest<ApiEnvelope<UserProfile>>('PUT', '/Auth/perfil', data);
      if (!result.success) throw new ApiFailure(400, result.error);
      if (generation !== this.generation) throw new ApiFailure(401, 'La sesión cambió.');
      this.profile.set(result.data);
      await this.persist();
      return result.data;
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Solicita el código de recuperación sin revelar si el correo está registrado. */
  async recover(email: string): Promise<void> {
    try {
      await firstValueFrom(this.http.post(this.base + '/Auth/RecuperarContrasena', { email }));
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Envía el código recibido y la nueva contraseña; no conserva ninguno de ellos. */
  async resetPassword(email: string, codigo: string, nuevaContrasena: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(this.base + '/Auth/RestablecerContrasena', {
          email,
          codigo,
          nuevaContrasena,
        }),
      );
    } catch (error) {
      throw apiFailure(error);
    }
  }

  /** Revoca la familia de sesión cuando hay conexión y elimina siempre la copia local. */
  async logout(): Promise<void> {
    const current = this.tokens();
    await this.clear();
    if (current) {
      try {
        await firstValueFrom(
          this.http.post(this.base + '/Auth/logout', { refreshToken: current.refreshToken }),
        );
      } catch {
        /* La salida local sigue disponible aunque el servidor no responda. */
      }
    }
  }

  /** Retira una sesión rechazada sin volver a enviar credenciales inválidas. */
  async clear(): Promise<void> {
    ++this.generation;
    this.tokens.set(null);
    this.profile.set(null);
    await this.store(null);
  }

  /** Consulta el perfil con un único reintento si el token venció durante la petición. */
  private async ownRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await this.accessToken();
    try {
      return await firstValueFrom(
        this.http.request<T>(method, this.base + path, { body, headers: this.headers(token) }),
      );
    } catch (error) {
      if (apiFailure(error).status !== 401) throw error;
      const renewed = await this.accessToken(true);
      return firstValueFrom(
        this.http.request<T>(method, this.base + path, { body, headers: this.headers(renewed) }),
      );
    }
  }

  /** Restaura los permisos desde el servidor; la copia local solo ayuda si la red está caída. */
  private async restoreStored(): Promise<void> {
    const generation = this.generation;
    try {
      const stored = await this.storage.read();
      if (!validSession(stored) || generation !== this.generation) return;
      this.tokens.set(stored.tokens);
      this.profile.set(stored.profile);
      const profile = await this.ownRequest<UserProfile>('GET', '/Auth/perfil');
      if (generation !== this.generation) return;
      this.profile.set(profile);
      await this.persist();
    } catch (error) {
      if (apiFailure(error).status !== 0 && generation === this.generation) await this.clear();
    }
  }

  /** Rota el refresh token y evita resucitar una sesión cerrada durante la solicitud. */
  private async refresh(previous: AuthTokens): Promise<AuthTokens> {
    const generation = this.generation;
    try {
      const tokens = await firstValueFrom(
        this.http.post<AuthTokens>(this.base + '/Auth/refresh', {
          refreshToken: previous.refreshToken,
        }),
      );
      if (generation !== this.generation || this.tokens() !== previous)
        throw new ApiFailure(401, 'La sesión cambió.');
      this.tokens.set(tokens);
      await this.persist();
      return tokens;
    } catch (error) {
      const failure = apiFailure(error);
      if (failure.status === 401 && generation === this.generation) await this.clear();
      throw failure;
    }
  }

  /** Guarda los datos de sesión mediante el adaptador apropiado de la plataforma. */
  private async persist(): Promise<void> {
    const tokens = this.tokens(),
      profile = this.profile();
    if (tokens && profile) await this.store({ tokens, profile });
  }

  /** Ordena escrituras y descarta las de una sesión anterior, incluso en almacenamiento nativo asíncrono. */
  private store(value: StoredSession | null, generation = this.generation): Promise<void> {
    const operation = this.storageQueue
      .catch(() => undefined)
      .then(async () => {
        if (generation !== this.generation) return;
        if (value) await this.storage.write(value);
        else await this.storage.clear();
      });
    this.storageQueue = operation;
    return operation;
  }

  /** Encapsula la cabecera Bearer sin exponer el token en mensajes o registros. */
  private headers(token: string): HttpHeaders {
    return new HttpHeaders({ Authorization: 'Bearer ' + token });
  }
}
