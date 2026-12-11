import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SesionApi } from '../core/api/sesion-api';
import { normalizeReservationSearch } from '../core/demo/reservation-demo';

interface CuentaCaja {
  id: number;
  clienteId: number;
  tipo: number;
  huesped: string;
  totalCargos: number;
  totalPagos: number;
  totalReversos: number;
}

interface Cargo {
  id: number;
  concepto: string;
  cantidad: number;
  precioUnitario: number;
  total: number;
}

interface PagoCaja {
  id: number;
  cuentaId: number;
  fechaPagoUtc: string;
  metodoPago: number;
  estado: number;
  monto: number;
  totalReversos: number;
}

interface FacturaResumen {
  id: number;
  numero: string;
  cuentaId: number;
  total: number;
}

interface Factura {
  facturaId: number;
  numero: string;
  nombreReceptor: string;
  fechaEmisionUtc: string;
  subtotal: number;
  descuento: number;
  impuestos: number;
  total: number;
  detalles: { cargoCuentaId: number; descripcion: string; impuestos: number; total: number }[];
}

interface CajaDatos {
  cuentas: CuentaCaja[];
  estadias: { id: number; clienteId: number; habitacion: string }[];
  pagos: PagoCaja[];
  facturas: FacturaResumen[];
}

interface Comprobante {
  numero: string;
  cuentaId: number;
  fechaPagoUtc: string;
  metodoPago: number;
  monto: number;
  totalReversos: number;
  montoNeto: number;
}

@Component({
  selector: 'app-caja',
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './caja.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    './caja.css',
  ],
})
export class Caja {
  private readonly api = inject(SesionApi);
  private readonly idSolicitado = Number(
    inject(ActivatedRoute).snapshot.queryParamMap.get('cuenta'),
  );
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('operacionDialogo');
  private clavePago: string | null = null;
  readonly sesion = this.api.sesion;
  readonly datos = signal<CajaDatos>({ cuentas: [], estadias: [], pagos: [], facturas: [] });
  readonly seleccion = signal<number | null>(null);
  readonly cuenta = computed(() =>
    this.datos().cuentas.find((item) => item.id === this.seleccion()),
  );
  readonly cargos = signal<Cargo[]>([]);
  readonly comprobante = signal<Comprobante | null>(null);
  readonly factura = signal<Factura | null>(null);
  readonly tab = signal<'cuentas' | 'comprobantes' | 'facturas'>('cuentas');
  readonly query = signal('');
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly mensaje = signal('');
  readonly errorOperacion = signal('');
  readonly operacion = signal<'pago' | 'cargo'>('pago');
  readonly cuentaOperacion = signal<CuentaCaja | null>(null);
  readonly metodo = signal(1);
  readonly monto = signal('');
  readonly referencia = signal('');
  readonly estadia = signal(0);
  readonly metodos = { 1: 'Efectivo', 2: 'Tarjeta', 3: 'Transferencia' } as Record<number, string>;
  readonly estadiasCliente = computed(() =>
    this.datos().estadias.filter((item) => item.clienteId === this.cuentaOperacion()?.clienteId),
  );
  readonly filtradas = computed(() => {
    const texto = normalizeReservationSearch(this.query().trim());
    return this.datos().cuentas.filter((item) =>
      normalizeReservationSearch(item.huesped + ' ' + item.id).includes(texto),
    );
  });

  ngOnInit() {
    if (this.sesion()) void this.recargar(this.idSolicitado);
  }

  saldo(cuenta: CuentaCaja) {
    return Math.round((cuenta.totalCargos - cuenta.totalPagos + cuenta.totalReversos) * 100) / 100;
  }

  async seleccionar(id: number) {
    this.seleccion.set(id);
    this.cargos.set([]);
    try {
      const respuesta = await this.api.consultar<{ cargos: Cargo[] }>('Cuenta/' + id + '/Cargos');
      if (this.seleccion() === id) this.cargos.set(respuesta.cargos);
    } catch (error) {
      if (this.seleccion() === id) this.mensaje.set(this.textoError(error));
    }
  }

  async verPago(pago: PagoCaja) {
    this.comprobante.set(null);
    this.mensaje.set('');
    try {
      this.comprobante.set(
        await this.api.consultar<Comprobante>(
          'Cuenta/' + pago.cuentaId + '/Pagos/' + pago.id + '/Comprobante',
        ),
      );
    } catch (error) {
      this.mensaje.set(this.textoError(error));
    }
  }

  async verFactura(id: number) {
    this.factura.set(null);
    this.mensaje.set('');
    try {
      this.factura.set(await this.api.consultar<Factura>('Factura/' + id));
    } catch (error) {
      this.mensaje.set(this.textoError(error));
    }
  }

  async emitirFactura(cuenta: CuentaCaja) {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.mensaje.set('');
    try {
      const factura = await this.api.consultar<Factura>(
        'Factura/Cuenta/' + cuenta.id + '/Emitir',
        this.api.post(),
      );
      this.factura.set(factura);
      this.tab.set('facturas');
      this.mensaje.set('Factura ' + factura.numero + ' disponible.');
      await this.recargar(null);
    } catch (error) {
      this.mensaje.set(this.textoError(error));
    } finally {
      this.guardando.set(false);
    }
  }

  abrir(cuenta: CuentaCaja, operacion: 'pago' | 'cargo') {
    this.cuentaOperacion.set(cuenta);
    this.operacion.set(operacion);
    this.monto.set(this.saldo(cuenta).toFixed(2));
    this.metodo.set(1);
    this.referencia.set('');
    this.estadia.set(0);
    this.errorOperacion.set('');
    this.clavePago = null;
    this.dialogo().nativeElement.showModal();
  }

  async confirmar() {
    const cuenta = this.cuentaOperacion();
    if (!cuenta || this.guardando()) return;
    this.errorOperacion.set('');
    this.guardando.set(true);
    try {
      if (this.operacion() === 'pago') {
        const monto = Number(this.monto());
        const referencia = this.referencia().trim();
        if (!/^\d+(\.\d{1,2})?$/.test(this.monto()) || monto <= 0 || monto > this.saldo(cuenta)) {
          this.errorOperacion.set(
            'Ingresá un monto positivo que no supere el saldo, con hasta dos decimales.',
          );
          return;
        }
        if (this.metodo() !== 1 && !referencia) {
          this.errorOperacion.set('Ingresá la referencia del pago.');
          return;
        }
        this.clavePago ??= crypto.randomUUID();
        await this.api.consultar(
          'Cuenta/' + cuenta.id + '/Pagos',
          this.api.post({
            monto,
            metodoPago: this.metodo(),
            referencia: referencia || null,
            claveIdempotencia: this.clavePago,
          }),
        );
        this.mensaje.set('Pago registrado.');
      } else {
        const resultado = await this.api.consultar<{ cuentaDestinoId: number }>(
          'Caja/' + cuenta.id + '/Trasladar/' + this.estadia(),
          this.api.post(),
        );
        this.seleccion.set(resultado.cuentaDestinoId);
        this.mensaje.set('Consumos trasladados a la cuenta de hospedaje.');
      }
      this.dialogo().nativeElement.close();
      await this.recargar(this.seleccion());
    } catch (error) {
      this.errorOperacion.set(this.textoError(error));
    } finally {
      this.guardando.set(false);
    }
  }

  private async recargar(id: number | null) {
    this.cargando.set(true);
    try {
      const datos = await this.api.consultar<CajaDatos>('Caja');
      this.datos.set(datos);
      const seleccion = datos.cuentas.find((item) => item.id === id) ?? datos.cuentas[0];
      if (seleccion) await this.seleccionar(seleccion.id);
      else this.seleccion.set(null);
    } catch (error) {
      this.mensaje.set(this.textoError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  private textoError(error: unknown) {
    return error instanceof Error ? error.message : 'No se pudo completar la operación.';
  }
}
