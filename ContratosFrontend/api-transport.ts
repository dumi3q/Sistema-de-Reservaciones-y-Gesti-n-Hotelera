/** Permite que nuestras peticiones reciban JSON de ngrok, sin alterar otros servidores. */
export function apiTransportHeaders(base: string): Record<string, string> {
  try {
    const url = new URL(base);
    const domains = [
      "ngrok-free.dev",
      "ngrok-free.app",
      "ngrok.app",
      "ngrok.dev",
    ];
    if (
      url.protocol === "https:" &&
      domains.some((domain) => url.hostname.endsWith("." + domain))
    ) {
      return { "ngrok-skip-browser-warning": "1" };
    }
  } catch {
    // La ruta relativa /api pertenece al proxy local y no necesita cabeceras de ngrok.
  }
  return {};
}
