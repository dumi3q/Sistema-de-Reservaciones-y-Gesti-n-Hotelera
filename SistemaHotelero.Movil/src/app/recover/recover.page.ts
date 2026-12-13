import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonContent,
  IonInput,
  IonButton,
} from '@ionic/angular';

/** Presenta solicitud, confirmación y cambio de contraseña sin enviar correos ni almacenar secretos. */
@Component({
  selector: 'app-recover',
  imports: [
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonInput,
    IonButton,
  ],
  templateUrl: './recover.page.html',
  styleUrl: './recover.page.scss',
})
export class RecoverPage {
  readonly step = signal<'email' | 'sent' | 'reset' | 'done'>('email');
  readonly message = signal('');
  readonly visible = signal(false);
  email = '';
  password = '';
  confirm = '';

  /** Revisa el correo y abre la confirmación del flujo simulado. */
  request(): void {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.message.set('Escribe un correo electrónico válido.');
      return;
    }
    this.message.set('');
    this.step.set('sent');
  }

  /** Valida la nueva contraseña y limpia los campos al terminar la vista de prueba. */
  reset(): void {
    if (this.password.length < 8 || this.password !== this.confirm) {
      this.message.set('Usa al menos 8 caracteres y repite la misma contraseña.');
      return;
    }
    this.password = '';
    this.confirm = '';
    this.message.set('');
    this.step.set('done');
  }
}
