import { CurrencyPipe } from '@angular/common';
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
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  AlertController,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Reúne atención, comandas y cuenta de una mesa sin registrar cobros. */
@Component({
  selector: 'app-waiter-table',
  imports: [
    CurrencyPipe,
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter-table.page.html',
  styleUrl: './waiter-table.page.scss',
})
export class WaiterTablePage {
  private readonly route = inject(ActivatedRoute);
  private readonly parameters = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => this.parameters().get('id') ?? '');
  readonly work = inject(StaffOperationsService);
  readonly table = computed(() => this.work.tables().find((item) => item.id === this.id()));
  readonly orders = computed(() =>
    this.work.orders().filter((item) => item.tableId === this.id() && item.visit === this.table()?.visit),
  );
  readonly total = computed(() =>
    this.orders()
      .filter((item) => item.status !== 'Cancelado')
      .reduce((sum, item) => sum + this.work.total(item.lines), 0),
  );
  readonly people = signal(1);
  readonly message = signal('');
  private readonly alerts = inject(AlertController);
  /** Aplica una acción de mesa y anuncia el resultado de la simulación. */
  act(action: 'seat' | 'attend' | 'bill' | 'finish' | 'clean'): void {
    this.message.set(
      this.work.tableAction(this.id(), action, this.people())
        ? 'Mesa actualizada en la demostración.'
        : 'Revisa el estado de la mesa, las personas y la conexión.',
    );
  }
  /** Confirma el fin de atención sin declarar una cuenta pagada. */
  async finish(): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Cerrar la atención?',
      message:
        'Confirma que la cuenta fue revisada con caja. Esta demo no registra un pago y dejará la mesa pendiente de limpieza.',
      buttons: [
        { text: 'Volver', role: 'cancel' },
        { text: 'Cerrar atención', handler: () => this.act('finish') },
      ],
    });
    await alert.present();
  }
}
