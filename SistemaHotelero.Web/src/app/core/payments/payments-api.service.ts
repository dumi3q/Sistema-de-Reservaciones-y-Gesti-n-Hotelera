import { inject, Injectable } from '@angular/core';
import type {
  AccountBalance,
  CashDesk,
  HotelInvoice,
  InvoiceSummary,
  PaymentEntry,
  PaymentReceipt,
  PaymentRequest,
  PaymentResult,
} from '../../../../../ContratosFrontend/pagos.models';
import { ApiClientService } from '../api/api-client.service';

/** Transporte económico compartido por las vistas; toda autorización se comprueba en el servidor. */
@Injectable({ providedIn: 'root' })
export class PaymentsApiService {
  private readonly api = inject(ApiClientService);

  /** Consulta las cuentas abiertas y los movimientos recientes de la caja administrativa. */
  cashDesk(): Promise<CashDesk> {
    return this.api.request('GET', 'Caja');
  }

  /** Lee el saldo contable; antes del check-in puede haber saldo a favor por el anticipo. */
  balance(id: number): Promise<AccountBalance> {
    return this.api.request('GET', 'Cuenta/Saldo/' + id);
  }

  /** Recupera una página de pagos de una cuenta propia o autorizada. */
  async payments(id: number, page = 1): Promise<PaymentEntry[]> {
    const result = await this.api.request<{ pagos: PaymentEntry[] }>(
      'GET',
      'Cuenta/' + id + '/Pagos?pagina=' + page + '&tamano=100',
    );
    return result.pagos;
  }

  /** Registra un pago recibido con una clave que se mantiene al reintentar la misma operación. */
  register(id: number, request: PaymentRequest): Promise<PaymentResult> {
    return this.api.request('POST', 'Cuenta/' + id + '/Pagos', request);
  }

  /** Obtiene un comprobante del servidor, distinto de la factura del hospedaje. */
  receipt(accountId: number, paymentId: number): Promise<PaymentReceipt> {
    return this.api.request('GET', 'Cuenta/' + accountId + '/Pagos/' + paymentId + '/Comprobante');
  }

  /** Lista documentos emitidos; el backend limita los del huésped a sus cuentas. */
  async invoices(accountId?: number, page = 1): Promise<InvoiceSummary[]> {
    const query = new URLSearchParams({ pagina: String(page), tamano: '100' });
    if (accountId) query.set('cuentaId', String(accountId));
    const result = await this.api.request<{ facturas: InvoiceSummary[] }>(
      'GET',
      'Factura/Listar?' + query,
    );
    return result.facturas;
  }

  /** Consulta las líneas de una factura autorizada. */
  invoice(id: number): Promise<HotelInvoice> {
    return this.api.request('GET', 'Factura/' + id);
  }

  /** Emite una factura solo cuando se cumplen las reglas de cuenta saldada y check-out. */
  issue(accountId: number): Promise<HotelInvoice> {
    return this.api.request('POST', 'Factura/Cuenta/' + accountId + '/Emitir');
  }

  /** Traslada una cuenta de consumo a una estadía; el servidor valida cliente y permisos. */
  transfer(accountId: number, stayId: number): Promise<unknown> {
    return this.api.request('POST', 'Caja/' + accountId + '/Trasladar/' + stayId);
  }
}
