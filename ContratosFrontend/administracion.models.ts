/** Contratos administrativos reales; no incluyen hashes, tokens ni contraseñas guardadas. */
export interface AdminRole {
  id: number;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
}
export interface AdminUser {
  id: number;
  personaId: number;
  nombreUsuario: string;
  email: string;
  nombreCompleto?: string;
  activo: boolean;
  roles: AdminRole[];
}
export interface AdminUserPage {
  pagina: number;
  tamanoPagina: number;
  total: number;
  usuarios: AdminUser[];
}
export interface AdminPerson {
  id: number;
  nombres: string;
  apellidos: string;
}
export interface AdminPersonPage {
  pagina: number;
  total: number;
  personas: AdminPerson[];
}
export interface AdminPermission {
  id: number;
  codigo: string;
  descripcion: string;
  asignado?: boolean;
}
export interface AdminUserWrite {
  nombreUsuario: string;
  email: string;
  rolIds: number[];
}
export interface AdminUserCreate extends AdminUserWrite {
  personaId?: number;
  nuevaPersona?: {
    nombres: string;
    apellidos: string;
    telefono: string | null;
  };
  contrasena: string;
}
export interface HotelSetting {
  clave: string;
  valor: string;
  descripcion: string | null;
  editable: boolean;
}
export interface SettingChange {
  clave: string;
  valor: string;
  valorEsperado: string;
}
export interface HotelTax {
  id: number;
  nombre: string;
  ambito: number;
  porcentaje: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
  activo: boolean;
}
export type TaxWrite = Omit<HotelTax, "id" | "activo">;

/** Valida los parámetros que la API admite; los metadatos de solo lectura se conservan sin cambios. */
export function settingError(key: string, value: string): string | null {
  const text = value.trim(),
    number = Number(text),
    numeric = /^\d+(?:\.\d+)?$/.test(text) && Number.isFinite(number);
  if (key === "HoraCheckOut" && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text))
    return "La hora de salida debe usar HH:mm.";
  if (
    key === "RecargoLateCheckOutPorHora" &&
    (!numeric ||
      number > 999999999 ||
      Math.abs(number * 100 - Math.round(number * 100)) > 0.00001)
  )
    return "El recargo debe ser un monto no negativo con hasta dos decimales.";
  if (key === "PrefijoReserva" && !/^[A-Za-z0-9-]{1,12}$/.test(text))
    return "El prefijo admite de 1 a 12 letras, números o guiones.";
  if (key === "HorasExpiracionPendiente" && (!numeric || number <= 0))
    return "Las horas de vencimiento deben ser mayores que cero.";
  if (key === "AnticipoTipo" && !["Porcentaje", "PrimeraNoche"].includes(text))
    return "Elegí porcentaje o primera noche.";
  if (key === "AnticipoValor" && (!numeric || number > 100))
    return "El anticipo porcentual debe estar entre 0 y 100.";
  return null;
}
