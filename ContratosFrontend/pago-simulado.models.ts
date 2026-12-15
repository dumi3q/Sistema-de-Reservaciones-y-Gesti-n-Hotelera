/** Solo estas tarjetas ficticias están permitidas; los números nunca se envían a la API. */
export const testCards = [
  {
    brand: "Visa",
    number: "4242424242424242",
    alias: "visa-aprobada",
    result: "Aprobada",
  },
  {
    brand: "Mastercard",
    number: "5555555555554444",
    alias: "mastercard-aprobada",
    result: "Aprobada",
  },
  {
    brand: "American Express",
    number: "378282246310005",
    alias: "amex-aprobada",
    result: "Aprobada",
  },
  {
    brand: "Visa",
    number: "4000000000000002",
    alias: "visa-rechazada",
    result: "Rechazada",
  },
] as const;

/** Detecta la marca para la vista, aunque la simulación solo acepta el catálogo anterior. */
export function cardBrand(value: string): string {
  const number = value.replace(/\D/g, "");
  if (/^4/.test(number)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(number)) return "Mastercard";
  if (/^3[47]/.test(number)) return "American Express";
  return "Tarjeta de prueba";
}

/** Valida los campos locales y devuelve únicamente un alias seguro para el servidor. */
export function testCardAlias(
  number: string,
  expiry: string,
  cvv: string,
  name: string,
  now = new Date(),
): string {
  const card = testCards.find((c) => c.number === number.replace(/\D/g, ""));
  if (!card)
    throw new Error(
      "Usá una de las tarjetas de prueba indicadas. No ingresés una tarjeta real.",
    );
  if (!name.trim())
    throw new Error("Escribí un nombre ficticio para la tarjeta.");
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry);
  if (!match || new Date(2000 + Number(match[2]), Number(match[1]), 1) <= now)
    throw new Error("Usá una fecha de vencimiento futura con formato MM/AA.");
  if (!(card.brand === "American Express" ? /^\d{4}$/ : /^\d{3}$/).test(cvv))
    throw new Error(
      "Usá un CVV ficticio de " +
        (card.brand === "American Express" ? "4" : "3") +
        " dígitos.",
    );
  return card.alias;
}

export interface SimulatedPaymentRequest {
  reservacionId: number;
  claveIdempotencia: string;
  tarjetaPrueba: string;
  alcance: "anticipo" | "total";
}
export interface SimulatedPaymentResult {
  pagoId: number;
  cuentaId: number;
  monto: number;
  estadoReserva: number;
  reutilizado: boolean;
  simulado: boolean;
}
