import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  AlertController,
} from '@ionic/angular';

import { orderStates } from '../../../../ContratosFrontend/restaurante.models';
import { GuestRoomCartService } from '../core/restaurante/guest-room-cart.service';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Seguimiento propio real; el huésped consulta estados, pero solo cocina y meseros pueden avanzarlos. */
@Component({
  selector: 'app-order-detail',
  providers: [RestaurantStateService],
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    ViewStateComponent,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './order-detail.page.html',
  styleUrl: './order-detail.page.scss',
})
export class OrderDetailPage {
  readonly cart = inject(GuestRoomCartService);
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => Number(this.params().get('id')));
  readonly states = orderStates;
  private alertOpen = false;
  /** Actualiza el seguimiento cada vez que Ionic muestra la ficha. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** El servidor filtra el propietario; no se buscan pedidos en una colección ficticia del teléfono. */
  async load(): Promise<void> {
    if (this.cart.busy() || this.state.loading()) return;
    this.state.detail.set(null);
    const detail = await this.state.read(() => this.api.detail(this.id()));
    if (detail) this.state.detail.set(detail);
  }
  /** Copia el pedido a un borrador sin modificar todavía el original ni perder otro carrito. */
  async edit(): Promise<void> {
    const order = this.state.detail();
    if (!order || order.modalidad !== 1 || order.estadoPedido > 2 || this.cart.busy() || this.cart.uncertain()) return;
    if (this.cart.count()) {
      this.state.error.set('Terminá o descartá el carrito actual antes de editar este pedido.');
      return;
    }
    this.cart.beginEdit(order);
    await this.router.navigateByUrl('/app/cart');
  }
  /** Solicita motivo y confirmación mediante el diálogo nativo antes de cancelar. */
  async cancel(): Promise<void> {
    const order = this.state.detail();
    if (!order || order.estadoPedido > 2 || this.cart.busy() || this.cart.uncertain() || this.alertOpen) return;
    this.alertOpen = true;
    try {
      const alert = await this.alerts.create({
        header: 'Cancelar pedido',
        message: 'Solo se cancela antes de empezar la preparación. Indicá el motivo.',
        inputs: [
          { name: 'motivo', type: 'textarea', placeholder: 'Motivo de cancelación', attributes: { maxlength: 250 } },
        ],
        buttons: [
          { text: 'Conservar', role: 'cancel' },
          { text: 'Confirmar cancelación', role: 'confirm' },
        ],
      });
      await alert.present();
      const result = await alert.onDidDismiss<{ values?: { motivo?: string } }>();
      if (result.role !== 'confirm') return;
      const reason = result.data?.values?.motivo?.trim() ?? '';
      if (!reason) {
        this.state.error.set('Indicá el motivo de cancelación.');
        return;
      }
      if (await this.cart.cancel(order.id, reason)) await this.load();
    } finally {
      this.alertOpen = false;
    }
  }
}
