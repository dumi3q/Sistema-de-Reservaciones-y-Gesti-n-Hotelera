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

/** Presenta el seguimiento de un pedido y permite recorrer estados ficticios sin una cocina conectada. */
@Component({
  selector: 'app-order-detail',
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
  templateUrl: './order-detail.page.html',
  styleUrl: './order-detail.page.scss',
})
export class OrderDetailPage {
  readonly demo = inject(HotelMobileService);
  private readonly route = inject(ActivatedRoute);
  private readonly parameters = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => this.parameters().get('id') ?? '');
  private readonly router = inject(Router);
  readonly order = computed(() => this.demo.orders().find((item) => item.id === this.id()));
  readonly stages = ['Recibido', 'Confirmado', 'Preparando', 'Listo', 'En camino', 'Entregado'];
  private readonly alerts = inject(AlertController);

  /** Regresa al carrito si el pedido ya no existe en la sesión local. */
  goBack(): void {
    void this.router.navigateByUrl('/app/cart');
  }

  /** Obtiene si la etapa ya fue alcanzada para mostrar texto e indicador accesibles. */
  reached(index: number): boolean {
    return this.stages.indexOf(this.order()?.status ?? '') >= index;
  }

  /** Confirma la cancelación para evitar perder el pedido por un toque accidental. */
  async cancel(): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Cancelar el pedido?',
      message: 'Solo puede cancelarse antes de que empiece su preparación.',
      buttons: [
        { text: 'Conservar', role: 'cancel' },
        { text: 'Cancelar pedido', role: 'destructive', handler: () => this.demo.cancelOrder(this.id()) },
      ],
    });
    await alert.present();
  }
}
