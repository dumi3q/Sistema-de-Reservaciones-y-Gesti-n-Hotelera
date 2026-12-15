import { Component, computed, input } from '@angular/core';

/** Presenta exclusivamente los datos reales recibidos por la ficha de recepción. */
@Component({
  selector: 'app-contacto-cliente',
  templateUrl: './contacto-cliente.html',
  styleUrl: './contacto-cliente.css',
})
export class ContactoCliente {
  readonly phone = input<string | null>(null);
  readonly email = input<string | null>(null);
  readonly reservationCode = input('');
  readonly phoneLink = computed(() => {
    const phone = this.phone()?.replace(/[^+\d]/g, '');
    return phone ? 'tel:' + phone : '';
  });
  readonly emailLink = computed(() =>
    this.email()
      ? 'mailto:' +
        encodeURIComponent(this.email()!) +
        '?subject=' +
        encodeURIComponent(
          this.reservationCode()
            ? 'Consulta de reserva ' + this.reservationCode()
            : 'Contacto de HotelHub',
        )
      : '',
  );
}
