/** Lee únicamente la URL pública de conexión; este archivo nunca contiene secretos del servidor. */
export function deploymentApiUrl(fallback: string): string {
  const runtime = globalThis as typeof globalThis & {
    HOTELHUB_CONFIG?: { apiBaseUrl?: unknown };
  };
  const value = runtime.HOTELHUB_CONFIG?.apiBaseUrl;
  if (value === undefined) return fallback;
  if (typeof value !== "string")
    throw new Error("La dirección de la API no es válida.");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname.replace(/\/$/, "") !== "/api"
  ) {
    throw new Error("La API publicada debe usar HTTPS y terminar en /api.");
  }
  return url.origin + "/api";
}
