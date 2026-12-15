/** Respuesta real de acceso o renovación. No se almacena nunca la contraseña del formulario. */
export interface AuthTokens {
  token: string;
  refreshToken: string;
  expiraUtc: string;
  refreshExpiraUtc: string;
}

/** Datos propios y permisos consultados en la API después del acceso. */
export interface UserProfile {
  id: number;
  nombreUsuario: string;
  email: string;
  nombres: string;
  apellidos: string;
  emailContacto: string | null;
  telefono: string | null;
  nacionalidad: string | null;
  fechaNacimiento: string | null;
  tipoDocumentoId: number | null;
  numeroDocumento: string | null;
  preferencias: string | null;
  clienteId: number | null;
  cuentaConsumoId: number | null;
  roles: string[];
  permisos: string[];
}

/** Estado persistible de sesión; el adaptador de cada plataforma decide dónde conservarlo. */
export interface StoredSession {
  tokens: AuthTokens;
  profile: UserProfile;
}

/** Campos permitidos en la actualización del perfil propio. */
export type UpdateProfile = Pick<
  UserProfile,
  | "nombres"
  | "apellidos"
  | "emailContacto"
  | "telefono"
  | "nacionalidad"
  | "fechaNacimiento"
  | "tipoDocumentoId"
  | "numeroDocumento"
  | "preferencias"
>;

/** Datos que espera el registro real de un huésped. */
export interface RegisterGuest {
  nombres: string;
  apellidos: string;
  nombreUsuario: string;
  email: string;
  contrasena: string;
}

/** Sobre de respuesta empleado por hospedaje y por la actualización del perfil. */
export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error: string;
  codigo: string | null;
}
