import { Component, input, output } from '@angular/core';
import { IonButton, IonSkeletonText } from '@ionic/angular';

/** Comparte estados de carga, error y vacío con las páginas que consultan información. */
@Component({
  selector: 'app-view-state',
  imports: [IonButton, IonSkeletonText],
  templateUrl: './view-state.component.html',
  styleUrl: './view-state.component.scss',
})
export class ViewStateComponent {
  readonly state = input<'loading' | 'error' | 'empty'>('loading');
  readonly title = input('Estamos preparando tu información');
  readonly detail = input('');
  readonly action = input('Reintentar');
  readonly retry = output<void>();
}
