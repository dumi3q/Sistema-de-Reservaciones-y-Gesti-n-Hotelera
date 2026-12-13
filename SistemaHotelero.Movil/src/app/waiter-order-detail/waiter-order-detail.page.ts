import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  AlertController,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Muestra la comanda y confirma entrega o cancelación según su estado. */
@Component({
  selector: 'app-waiter-order-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter-order-detail.page.html',
  styleUrl: './waiter-order-detail.page.scss',
})
export class WaiterOrderDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly parameters = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => this.parameters().get('id') ?? '');
  readonly work = inject(StaffOperationsService);
  readonly order = computed(() => this.work.orders().find((item) => item.id === this.id()));
  readonly message = signal('');
  private readonly alerts = inject(AlertController);
  /** Cambia el estado ficticio y anuncia el resultado. */
  act(action: 'prepare' | 'ready' | 'deliver' | 'cancel'): void {
    this.message.set(
      this.work.orderAction(this.id(), action)
        ? 'Comanda actualizada en la demostración.'
        : 'Revisa la conexión y la etapa actual.',
    );
  }
  /** Pide confirmar entrega o cancelación para evitar toques accidentales. */
  async confirm(action: 'deliver' | 'cancel'): Promise<void> {
    const alert = await this.alerts.create({
      header: action === 'deliver' ? '¿Entregar esta comanda?' : '¿Cancelar esta comanda?',
      message:
        action === 'deliver'
          ? 'Comprueba que los platos llegaron a la mesa correcta.'
          : 'Solo se cancela antes de empezar la preparación.',
      buttons: [
        { text: 'Volver', role: 'cancel' },
        { text: action === 'deliver' ? 'Confirmar entrega' : 'Cancelar comanda', handler: () => this.act(action) },
      ],
    });
    await alert.present();
  }
}
