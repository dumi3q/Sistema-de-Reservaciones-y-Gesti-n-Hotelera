import { Component, computed, effect, input, signal } from '@angular/core';
import { IonButton, IonSkeletonText } from '@ionic/angular';

/** Reserva espacio para una imagen y presenta carga, texto alternativo y reintento si falla. */
@Component({
  selector: 'app-hotel-image',
  imports: [IonButton, IonSkeletonText],
  templateUrl: './hotel-image.component.html',
  styleUrl: './hotel-image.component.scss',
})
export class HotelImageComponent {
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly attempt = signal(0);
  readonly url = computed(() => this.src() + (this.attempt() ? '?retry=' + this.attempt() : ''));

  /** Reinicia el estado cuando la galería o una página selecciona otra imagen. */
  constructor() {
    effect(() => {
      this.src();
      this.attempt.set(0);
      this.state.set('loading');
    });
  }

  /** Solicita de nuevo la imagen sin cambiar la reserva ni los datos de la página. */
  retry(): void {
    this.state.set('loading');
    this.attempt.update((value) => value + 1);
  }
}
