import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonFooter,
  IonHeader,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Prepara una comanda por mesa y permite revisarla antes de enviarla. */
@Component({
  selector: 'app-waiter-compose',
  imports: [
    CurrencyPipe,
    RouterLink,
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonContent,
    IonFooter,
    IonHeader,
    IonSearchbar,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter-compose.page.html',
  styleUrl: './waiter-compose.page.scss',
})
export class WaiterComposePage {
  private readonly route = inject(ActivatedRoute);
  private readonly parameters = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => this.parameters().get('id') ?? '');
  readonly work = inject(StaffOperationsService);
  readonly table = computed(() => this.work.tables().find((item) => item.id === this.id()));
  readonly category = signal('Todas');
  readonly search = signal('');
  readonly note = signal('');
  readonly message = signal('');
  readonly review = signal(false);
  readonly draft = computed(() => this.work.draft(this.id()));
  readonly count = computed(() => this.draft().reduce((sum, item) => sum + item.quantity, 0));
  readonly dishes = computed(() =>
    this.work.hotel.dishes.filter(
      (item) =>
        (this.category() === 'Todas' || item.category === this.category()) &&
        item.name.toLocaleLowerCase('es').includes(this.search().trim().toLocaleLowerCase('es')),
    ),
  );
  private readonly router = inject(Router);
  /** Consulta cantidades del borrador de esta mesa. */
  quantity(id: number): number {
    return this.work.drafts()[this.id()]?.[id] ?? 0;
  }
  /** Guarda la comanda de muestra y abre su seguimiento. */
  send(): void {
    const id = this.work.send(this.id(), this.note());
    if (!id) {
      this.message.set('Revisa la mesa, el carrito y la conexión antes de enviar.');
      return;
    }
    this.note.set('');
    this.review.set(false);
    void this.router.navigate(['/app/waiter/orders', id]);
  }
}
