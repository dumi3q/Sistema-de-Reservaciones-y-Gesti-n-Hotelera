import { Component, inject, signal } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonButton,
  IonCard,
  IonCardContent,
  IonBadge,
} from '@ionic/angular';

import { HotelMobileService } from '../core/hotel-mobile.service';

/** Prepara solicitudes ficticias de limpieza, toallas o mantenimiento para la visita. */
@Component({
  selector: 'app-requests',
  imports: [
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonButton,
    IonCard,
    IonCardContent,
    IonBadge,
  ],
  templateUrl: './requests.page.html',
  styleUrl: './requests.page.scss',
})
export class RequestsPage {
  readonly demo = inject(HotelMobileService);
  readonly type = signal('');
  readonly detail = signal('');
  readonly message = signal('');
  readonly types = [
    'Asesoría para reservar',
    'Toallas',
    'Limpieza',
    'Mantenimiento',
    'Ayuda con un pedido',
    'Otra consulta',
  ];

  /** Valida la descripción y añade la solicitud al historial local. */
  submit(): void {
    if (!this.demo.online()) {
      this.message.set('Necesitas conexión para enviar la solicitud.');
      return;
    }
    if (!this.types.includes(this.type()) || this.detail().trim().length < 5) {
      this.message.set('Selecciona un servicio y describe qué necesitas con al menos 5 caracteres.');
      return;
    }
    this.demo.requests.update((items) => [
      {
        id: 'SOL-' + String(items.length + 1).padStart(3, '0'),
        type: this.type(),
        detail: this.detail().trim(),
        status: 'Pendiente',
      },
      ...items,
    ]);
    this.demo.notify('Solicitud de servicio enviada en la demostración.');
    this.type.set('');
    this.detail.set('');
    this.message.set('Solicitud de prueba enviada.');
  }
}
