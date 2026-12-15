import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { bookingStatus } from '../../../../ContratosFrontend/hospedaje.models';
import { paymentMethod, paymentStatus } from '../../../../ContratosFrontend/pagos.models';
import { AccountPaymentsFacade } from '../core/payments/account-payments.facade';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Consulta anticipos y comprobantes del huésped; la acreditación la realiza caja. */
@Component({
  selector: 'app-pago-reserva',
  providers: [AccountPaymentsFacade],
  imports: [CurrencyPipe, DatePipe, RouterLink, Skeleton],
  templateUrl: './pago-reserva.html',
  styleUrls: ['../shared/explorer.css', '../shared/recepcion.css', './pago-reserva.css'],
})
export class PagoReserva {
  readonly state = inject(AccountPaymentsFacade);
  private readonly id = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('reserva'));
  readonly status = bookingStatus;
  readonly method = paymentMethod;
  readonly paymentStatus = paymentStatus;

  /** Carga la cuenta autorizada por el servidor al abrir la vista. */
  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  /** Revisa si caja ya registró el pago y cambió el estado de la reserva. */
  async refresh(): Promise<void> {
    await this.state.load(this.id);
  }

  /** Imprime únicamente información recibida del servidor. */
  print(): void {
    window.print();
  }
}
