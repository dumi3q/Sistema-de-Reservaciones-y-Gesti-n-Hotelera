import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonSelect,
  IonSelectOption,
  IonButton,
  IonCard,
  IonCardContent,
  IonFooter,
  IonToast,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { GuestRoomCartService } from '../core/restaurante/guest-room-cart.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Separa la carta del restaurante del carrito de servicio a la habitación. */
@Component({
  selector: 'app-dining',
  imports: [
    ViewStateComponent,
    CurrencyPipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSelect,
    IonSelectOption,
    IonButton,
    IonCard,
    IonCardContent,
    IonFooter,
    IonToast,
  ],
  templateUrl: './dining.page.html',
  styleUrl: './dining.page.scss',
})
export class DiningPage {
  readonly cart = inject(GuestRoomCartService);
  private readonly toastOverlay = viewChild(IonToast);
  readonly mode = signal('restaurante');
  readonly category = signal('Todas');
  readonly toast = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly categories = computed(() => ['Todas', ...new Set(this.cart.menu().map((d) => d.categoriaNombre))]);
  readonly dishes = computed(() =>
    this.cart.menu().filter((d) => this.category() === 'Todas' || d.categoriaNombre === this.category()),
  );
  /** Cada entrada consulta la carta real sin exigir sesión para leerla. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Reintenta únicamente la lectura pública, sin enviar pedidos. */
  async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      await this.cart.loadMenu();
      if (!this.categories().includes(this.category())) this.category.set('Todas');
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
  /** Retira el aviso al salir del menú para que no cubra la cabecera de otra página. */
  async ionViewWillLeave(): Promise<void> {
    const overlay = this.toastOverlay();
    if (overlay) {
      overlay.animated = false;
    }
    this.toast.set('');
    await overlay?.dismiss();
  }

  /** Agrega una unidad al carrito y muestra una confirmación de Ionic. */
  add(id: number, name: string): void {
    const overlay = this.toastOverlay();
    if (overlay) {
      overlay.animated = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    const before = this.cart.count();
    this.cart.adjust(id, 1);
    if (this.cart.count() > before)
      this.toast.set(name + ' agregado. ' + this.cart.count() + ' productos en el carrito.');
  }
}
