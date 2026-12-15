/** Error legible de transporte o validación, compartido por web y móvil. */
export class ApiFailure extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiFailure";
  }
}

/** Interpreta los sobres de hospedaje, mensajes directos y ProblemDetails de ASP.NET. */
export function apiFailure(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  const response = error as {
    status?: number;
    error?: {
      error?: string;
      mensaje?: string;
      title?: string;
      errors?: Record<string, string[]>;
    };
  };
  const status = response?.status ?? 0;
  const detail = response?.error;
  const fields = detail?.errors ?? {};
  const fieldMessage = Object.values(fields).flat().join(" ");
  const fallback =
    status === 0
      ? "No se pudo conectar con el hotel. Revisa la conexión."
      : status === 401
        ? "Tu sesión venció. Vuelve a iniciar sesión."
        : status === 403
          ? "Tu cuenta no tiene permiso para esta operación."
          : status === 429
            ? "Hay demasiados intentos. Espera un minuto y vuelve a probar."
            : "No se pudo completar la operación. Inténtalo de nuevo.";
  return new ApiFailure(
    status,
    detail?.error ||
      detail?.mensaje ||
      fieldMessage ||
      detail?.title ||
      fallback,
    fields,
  );
}

/** Valida la estructura mínima antes de restaurar una sesión guardada en el dispositivo. */
export function validSession(
  value: unknown,
): value is import("./auth.models").StoredSession {
  if (!value || typeof value !== "object") return false;
  const data = value as import("./auth.models").StoredSession;
  return (
    typeof data.tokens?.token === "string" &&
    typeof data.tokens.refreshToken === "string" &&
    typeof data.tokens.expiraUtc === "string" &&
    !!data.profile &&
    Number.isInteger(data.profile.id) &&
    Array.isArray(data.profile.roles) &&
    Array.isArray(data.profile.permisos)
  );
}
