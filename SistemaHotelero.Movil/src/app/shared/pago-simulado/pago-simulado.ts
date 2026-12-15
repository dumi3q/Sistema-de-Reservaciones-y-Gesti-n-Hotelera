import { CurrencyPipe } from '@angular/common';
import type { OnInit } from '@angular/core';
import { Component, inject, input, output, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonInput, IonButton, IonSelect, IonSelectOption } from '@ionic/angular';

import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import {
  testCards,
  cardBrand,
  testCardAlias,
  type SimulatedPaymentRequest,
  type SimulatedPaymentResult,
} from '../../../../../ContratosFrontend/pago-simulado.models';
import { ApiClientService } from '../../core/api/api-client.service';

/** Formulario académico; solo comunica alias y alcance a la API y borra los campos de tarjeta al finalizar. */
@Component({
  selector: 'app-pago-simulado',
  imports: [FormsModule, CurrencyPipe, RouterLink, IonInput, IonButton, IonSelect, IonSelectOption],
  templateUrl: './pago-simulado.html',
  styleUrl: './pago-simulado.scss',
})
export class PagoSimuladoComponent implements OnInit {
  private readonly api = inject(ApiClientService);
  readonly bookingId = input.required<number>();
  readonly deposit = input.required<number>();
  readonly remaining = input.required<number>();
  readonly paid = output<void>();
  readonly enabled = signal(false);
  readonly checking = signal(true);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly uncertain = signal(false);
  readonly number = signal('');
  readonly brand = computed(() => cardBrand(this.number()));
  readonly preview = computed(
    () =>
      this.number()
        .replace(/\D/g, '')
        .replace(/(.{4})/g, '$1 ')
        .trim() || '•••• •••• •••• ••••',
  );
  readonly cards = testCards;
  name = '';
  expiry = '';
  cvv = '';
  scope: 'anticipo' | 'total' = 'anticipo';
  private pending?: SimulatedPaymentRequest;

  /** Consulta si el servidor permite la simulación; ante una falla conserva la alternativa de pago pendiente. */
  async ngOnInit(): Promise<void> {
    if (this.deposit() <= 0) this.scope = 'total';
    try {
      this.enabled.set(
        (await this.api.request<{ habilitado: boolean }>('GET', 'PagoSimulado/Configuracion')).habilitado,
      );
    } catch {
      this.message.set('No se pudo consultar el pago de prueba. Podés dejar el pago pendiente y volver a intentarlo.');
    } finally {
      this.checking.set(false);
    }
  }

  /** Completa datos completamente ficticios para que no se necesite una tarjeta personal. */
  useCard(index: number): void {
    if (this.busy() || this.uncertain()) return;
    this.number.set(this.cards[index].number);
    this.name = 'HUESPED DE PRUEBA';
    this.expiry = '12/' + String(new Date().getFullYear() + 2).slice(-2);
    this.cvv = index === 2 ? '1234' : '123';
    this.message.set('Tarjeta ficticia preparada: ' + this.cards[index].result.toLowerCase() + '.');
  }

  /** Reutiliza la misma operación si se pierde la respuesta; un error de validación permite corregir los datos. */
  async pay(): Promise<void> {
    if (this.busy() || !this.enabled()) return;
    try {
      if (!this.pending) {
        const alias = testCardAlias(this.number(), this.expiry, this.cvv, this.name);
        this.pending = {
          reservacionId: this.bookingId(),
          claveIdempotencia: crypto.randomUUID(),
          tarjetaPrueba: alias,
          alcance: this.scope,
        };
      }
      this.busy.set(true);
      const result = await this.api.request<SimulatedPaymentResult>('POST', 'PagoSimulado/Pagar', this.pending);
      this.uncertain.set(false);
      this.pending = undefined;
      this.message.set(
        'Pago simulado registrado. ' +
          (result.estadoReserva === 2 ? 'Tu reserva está confirmada.' : 'Actualizando el estado de tu reserva.'),
      );
      this.paid.emit();
    } catch (error) {
      if (error instanceof Error && !('status' in error)) {
        this.message.set(error.message);
        return;
      }
      const failure = apiFailure(error);
      // Un conflicto o una pérdida de conexión conservan la clave y los mismos parámetros.
      const uncertain = failure.status === 0 || failure.status === 409 || failure.status >= 500;
      this.uncertain.set(uncertain);
      if (!uncertain) this.pending = undefined;
      this.message.set(failure.message + (uncertain ? ' Reintentá la misma operación; no cambiaremos su clave.' : ''));
    } finally {
      this.number.set('');
      this.name = '';
      this.expiry = '';
      this.cvv = '';
      this.busy.set(false);
    }
  }
}
