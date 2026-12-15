import { Component, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RecepcionOperationsFacade } from '../../core/recepcion/recepcion-operations.facade';

/** Diálogo accesible y resultado de ingreso; utiliza el estado de la página de recepción que lo contiene. */
@Component({
  selector: 'app-recepcion-operacion',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink],
  templateUrl: './recepcion-operacion.html',
  styleUrl: './recepcion-operacion.css',
})
export class RecepcionOperacion {
  readonly state = inject(RecepcionOperationsFacade);
  readonly revealed = signal(false);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  reason = '';
  readonly labels = {
    confirm: 'Confirmar reserva',
    cancel: 'Cancelar reserva',
    checkIn: 'Registrar check-in',
    checkOut: 'Registrar check-out',
  };

  /** Sincroniza el diálogo nativo y su foco con la operación preparada por la página. */
  constructor() {
    effect(() => {
      const pending = this.state.pending(),
        dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      if (pending && !dialog.open) {
        this.reason = '';
        dialog.showModal();
      } else if (!pending && dialog.open) dialog.close();
    });
    effect(() => {
      this.state.access();
      this.revealed.set(false);
    });
  }

  /** Conserva la operación durante el envío y permite volver sin alterar la reserva. */
  cancel(event?: Event): void {
    if (this.state.busy()) {
      event?.preventDefault();
      return;
    }
    this.state.pending.set(null);
  }
}
