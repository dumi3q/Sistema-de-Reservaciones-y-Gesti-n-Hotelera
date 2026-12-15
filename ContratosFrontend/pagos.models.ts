/** Registro contable de un pago recibido; no contiene número completo de tarjeta ni código de seguridad. */
export interface PaymentRequest {
  monto: number;
  metodoPago: number;
  referencia: string | null;
  ultimosCuatro: string | null;
  claveIdempotencia: string;
}
export interface PaymentResult {
  pagoId: number;
  cuentaId: number;
  monto: number;
  metodoPago: number;
  estado: number;
  claveIdempotencia: string;
}
export interface PaymentEntry {
  id: number;
  monto: number;
  metodoPago: number;
  referencia: string | null;
  ultimosCuatro: string | null;
  fechaPagoUtc: string;
  estado: number;
  reversos: { id: number; monto: number; motivo: string; fechaUtc: string }[];
}
export interface AccountBalance {
  cuentaId: number;
  totalCargos: number;
  pagosNetos: number;
  saldo: number;
}
export interface PaymentReceipt {
  simulado?: boolean;
  numero: string;
  pagoId: number;
  cuentaId: number;
  fechaPagoUtc: string;
  metodoPago: number;
  monto: number;
  estado: number;
  totalReversos: number;
  montoNeto: number;
}
export interface CashAccount {
  id: number;
  clienteId: number;
  tipo: number;
  estado: number;
  huesped: string;
  reservacionId: number | null;
  reservaCodigo: string | null;
  reservaEstado: number | null;
  anticipoRequerido: number;
  reservaTotal: number | null;
  fechaLimiteUtc: string | null;
  totalCargos: number;
  totalPagos: number;
  totalReversos: number;
}
export interface CashDesk {
  cuentas: CashAccount[];
  estadias: { id: number; habitacion: string; clienteId: number }[];
  pagos: {
    id: number;
    cuentaId: number;
    monto: number;
    metodoPago: number;
    estado: number;
    fechaPagoUtc: string;
    totalReversos: number;
  }[];
  facturas: { id: number; numero: string; cuentaId: number; total: number }[];
}
export interface InvoiceSummary {
  facturaId: number;
  cuentaId: number;
  numero: string;
  fechaEmisionUtc: string;
  total: number;
  estado: number;
}
export interface HotelInvoice extends InvoiceSummary {
  nombreReceptor: string;
  documentoReceptor: string;
  emailReceptor: string;
  subtotal: number;
  descuento: number;
  impuestos: number;
  detalles: {
    cargoCuentaId: number;
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    descuento: number;
    impuestos: number;
    total: number;
  }[];
}
/** Los códigos coinciden con el contrato de CuentaController. */
export function paymentMethod(method: number): string {
  return (
    (
      { 1: "Efectivo", 2: "Tarjeta", 3: "Transferencia" } as Record<
        number,
        string
      >
    )[method] ?? "Otro"
  );
}
/** Importe todavía permitido: anticipo antes de confirmar o saldo contable una vez generado el cargo. */
export function accountAmountDue(account: CashAccount): number {
  if (account.reservaEstado === 5 || account.reservaEstado === 4) return 0;
  const paid = account.totalPagos - account.totalReversos;
  return Math.max(
    0,
    Math.round(
      ((account.reservaEstado === 1
        ? account.anticipoRequerido
        : account.totalCargos) -
        paid) *
        100,
    ) / 100,
  );
}

/** Distingue pagos aplicados de movimientos reversados total o parcialmente. */
export function paymentStatus(payment: PaymentEntry): string {
  const reversed = payment.reversos.reduce(
    (total, item) => total + item.monto,
    0,
  );
  const prefix = payment.referencia?.startsWith("SIMULACION:")
    ? "Simulado · "
    : "";
  if (
    payment.estado !== 1 ||
    Math.round(reversed * 100) >= Math.round(payment.monto * 100)
  )
    return prefix + "Revertido";
  return prefix + (reversed > 0 ? "Reverso parcial" : "Aplicado");
}
