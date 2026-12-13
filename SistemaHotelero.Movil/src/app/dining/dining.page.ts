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

import { HotelMobileService } from '../core/hotel-mobile.service';

/** Separa la carta del restaurante del carrito de servicio a la habitación. */
@Component({
  selector: 'app-dining',
  imports: [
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
  readonly demo = inject(HotelMobileService);
  private readonly toastOverlay = viewChild(IonToast);
  readonly mode = signal('restaurante');
  readonly category = signal('Todas');
  readonly toast = signal('');
  readonly categories = ['Todas', 'Desayunos', 'Entradas', 'Platos fuertes', 'Postres', 'Bebidas'];
  readonly dishes = computed(() =>
    this.demo.dishes.filter((dish) => this.category() === 'Todas' || dish.category === this.category()),
  );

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
    this.demo.adjust(id, 1);
    this.toast.set(name + ' agregado al carrito');
  }
}
