import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButtons,
  IonBackButton,
  IonButton,
  IonCard,
  IonCardContent,
  IonBadge,
  AlertController,
} from '@ionic/angular';

import { HotelMobileService } from '../core/hotel-mobile.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Consulta una reserva concreta y conecta su ficha con pagos, ayuda y cancelación. */
@Component({
  selector: 'app-booking-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonBackButton,
    IonButton,
    IonCard,
    IonCardContent,
    IonBadge,
    ViewStateComponent,
  ],
  templateUrl: './booking-detail.page.html',
  styleUrl: './booking-detail.page.scss',
})
export class BookingDetailPage {
  readonly demo = inject(HotelMobileService);
  private readonly route = inject(ActivatedRoute);
  private readonly parameters = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => this.parameters().get('id') ?? '');
  private readonly router = inject(Router);
  readonly booking = computed(() => this.demo.bookings().find((item) => item.id === this.id()));
  private readonly alerts = inject(AlertController);

  /** Regresa al listado si el identificador ya no existe en la sesión local. */
  goBack(): void {
    void this.router.navigateByUrl('/app/bookings');
  }

  /** Solicita confirmación antes de cancelar la reserva mostrada en la ficha. */
  async cancel(): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Cancelar esta reserva?',
      message:
        'Se liberará la habitación en esta demostración. Si hay pagos, su revisión o devolución se gestionaría con recepción.',
      buttons: [
        { text: 'Conservar', role: 'cancel' },
        { text: 'Cancelar reserva', role: 'destructive', handler: () => this.demo.cancel(this.id()) },
      ],
    });
    await alert.present();
  }
}
