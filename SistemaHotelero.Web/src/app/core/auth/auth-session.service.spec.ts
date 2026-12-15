import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthSessionService } from './auth-session.service';
import { SessionStorageService } from './session-storage.service';
import type { AuthTokens, UserProfile } from '../../../../../ContratosFrontend/auth.models';

const profile: UserProfile = {
  id: 42,
  nombreUsuario: 'test.guest',
  email: 'guest@example.invalid',
  nombres: 'Ana',
  apellidos: 'Mora',
  emailContacto: null,
  telefono: null,
  nacionalidad: null,
  fechaNacimiento: null,
  tipoDocumentoId: null,
  numeroDocumento: null,
  preferencias: null,
  clienteId: 7,
  cuentaConsumoId: null,
  roles: ['Huesped'],
  permisos: ['Perfil.Propio', 'Reservaciones.Propias'],
};
const tokens: AuthTokens = {
  token: 'access',
  refreshToken: 'refresh',
  expiraUtc: new Date(Date.now() + 3600000).toISOString(),
  refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
};

describe('Autenticación real', () => {
  let auth: AuthSessionService;
  let http: HttpTestingController;
  let stored: unknown = null;
  beforeEach(() => {
    stored = null;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SessionStorageService,
          useValue: {
            read: async () => stored,
            write: async (value: unknown) => {
              stored = value;
            },
            clear: async () => {
              stored = null;
            },
          },
        },
      ],
    });
    auth = TestBed.inject(AuthSessionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  /** Completa la secuencia de acceso y perfil con respuestas HTTP controladas. */
  async function login(): Promise<void> {
    const pending = auth.login('test.guest', 'example-password');
    http.expectOne('/api/Auth/login').flush(tokens);
    await Promise.resolve();
    const request = http.expectOne('/api/Auth/perfil');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access');
    request.flush(profile);
    await pending;
  }

  it('no abre ni almacena una sesión cuando el registro requiere verificar el correo', async () => {
    const pending = auth
      .register({
        nombres: 'Ana',
        apellidos: 'Mora',
        nombreUsuario: 'ana',
        email: 'ana@example.invalid',
        contrasena: 'example-password',
      })
      .catch((error) => error);
    http
      .expectOne('/api/Auth/registro')
      .flush({
        verificacionRequerida: true,
        email: 'ana@example.invalid',
        mensaje: 'Revisá tu correo.',
      });
    const error = await pending;
    expect(error.name).toBe('EmailVerificationRequired');
    expect(error.email).toBe('ana@example.invalid');
    expect(auth.authenticated()).toBe(false);
    http.expectNone('/api/Auth/login');
  });

  it('no convierte permisos propios del huésped en acceso de personal', async () => {
    await login();
    expect(auth.authenticated()).toBe(true);
    expect(auth.staff()).toBe(false);
    expect(auth.can('Roles.Gestionar')).toBe(false);
    expect(JSON.stringify(stored)).not.toContain('example-password');
  });

  it('agrupa renovaciones simultáneas y conserva el token rotado', async () => {
    await login();
    const first = auth.accessToken(true),
      second = auth.accessToken(true);
    http
      .expectOne('/api/Auth/refresh')
      .flush({ ...tokens, token: 'rotated', refreshToken: 'rotated-refresh' });
    expect(await first).toBe('rotated');
    expect(await second).toBe('rotated');
    expect(await auth.accessToken()).toBe('rotated');
  });

  it('borra la sesión cuando el servidor rechaza la renovación', async () => {
    await login();
    const renewal = auth.accessToken(true).catch((error) => error.status);
    http
      .expectOne('/api/Auth/refresh')
      .flush({ mensaje: 'Sesión revocada' }, { status: 401, statusText: 'Unauthorized' });
    expect(await renewal).toBe(401);
    expect(auth.authenticated()).toBe(false);
    expect(stored).toBeNull();
  });

  it('no restaura una sesión cerrada mientras la renovación estaba pendiente', async () => {
    await login();
    const pending = auth.accessToken(true).catch((error) => error.status);
    const renewal = http.expectOne('/api/Auth/refresh');
    await auth.clear();
    renewal.flush({ ...tokens, token: 'late' });
    expect(await pending).toBe(401);
    expect(auth.authenticated()).toBe(false);
    expect(stored).toBeNull();
  });

  it('no vuelve a abrir la cuenta cuando llega un perfil después de salir', async () => {
    await login();
    const pending = auth
      .saveProfile({
        nombres: 'Ana',
        apellidos: 'Mora',
        emailContacto: null,
        telefono: null,
        nacionalidad: null,
        fechaNacimiento: null,
        tipoDocumentoId: null,
        numeroDocumento: null,
        preferencias: null,
      })
      .catch((error) => error.status);
    await Promise.resolve();
    const request = http.expectOne('/api/Auth/perfil');
    await auth.clear();
    request.flush({ success: true, data: profile });
    expect(await pending).toBe(401);
    expect(auth.authenticated()).toBe(false);
    expect(stored).toBeNull();
  });

  it('traduce los errores de validación sin guardar una identidad incompleta', async () => {
    const pending = auth.login('test.guest', 'incorrect').catch((error) => error.message);
    http
      .expectOne('/api/Auth/login')
      .flush(
        { mensaje: 'Usuario o contraseña incorrectos' },
        { status: 401, statusText: 'Unauthorized' },
      );
    expect(await pending).toBe('Usuario o contraseña incorrectos');
    expect(auth.profile()).toBeNull();
    expect(stored).toBeNull();
  });
});
